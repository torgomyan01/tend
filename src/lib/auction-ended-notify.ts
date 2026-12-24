import { formatAmd } from "@/lib/format";
import { getAuctionLowestOffer } from "@/lib/auction";
import { absoluteAppUrl } from "@/lib/absolute-app-url";
import { notifyUserById } from "@/lib/notifications/notify-user";
import { NOTIFICATION_KINDS } from "@/lib/notifications/in-app";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import { escapeTelegramHtml } from "@/lib/telegram";

const inflight = new Map<string, Promise<void>>();

export async function ensureAuctionEndedNotifications(
  userId: string,
): Promise<void> {
  const pending = inflight.get(userId);
  if (pending) {
    await pending;
    return;
  }

  const run = ensureAuctionEndedNotificationsOnce(userId).finally(() => {
    inflight.delete(userId);
  });
  inflight.set(userId, run);
  await run;
}

async function ensureAuctionEndedNotificationsOnce(
  userId: string,
): Promise<void> {
  await collapseDuplicateAuctionEndedNotifications(userId);

  const now = new Date();
  const ended = await prisma.tender.findMany({
    where: {
      clientId: userId,
      status: "ACTIVE",
      awardedBidId: null,
      endsAt: { lte: now },
    },
    select: {
      id: true,
      title: true,
    },
    take: 40,
  });
  if (ended.length === 0) return;

  const existing = await prisma.userNotification.findMany({
    where: {
      userId,
      kind: NOTIFICATION_KINDS.AUCTION_ENDED,
      tenderId: { in: ended.map((tender) => tender.id) },
    },
    select: { tenderId: true },
  });
  const alreadySent = new Set(
    existing.map((row) => row.tenderId).filter(Boolean),
  );

  for (const tender of ended) {
    if (alreadySent.has(tender.id)) continue;
    const duplicate = await prisma.userNotification.findFirst({
      where: {
        userId,
        kind: NOTIFICATION_KINDS.AUCTION_ENDED,
        tenderId: tender.id,
      },
      select: { id: true },
    });
    if (duplicate) {
      alreadySent.add(tender.id);
      continue;
    }
    await notifyAuctionEnded({
      userId,
      tenderId: tender.id,
      tenderTitle: tender.title,
    });
    alreadySent.add(tender.id);
  }

  await collapseDuplicateAuctionEndedNotifications(userId);
}

async function collapseDuplicateAuctionEndedNotifications(
  userId: string,
): Promise<void> {
  const rows = await prisma.userNotification.findMany({
    where: {
      userId,
      kind: NOTIFICATION_KINDS.AUCTION_ENDED,
      tenderId: { not: null },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, tenderId: true },
  });

  const keep = new Set<string>();
  const extras: string[] = [];
  for (const row of rows) {
    if (!row.tenderId) continue;
    if (keep.has(row.tenderId)) {
      extras.push(row.id);
    } else {
      keep.add(row.tenderId);
    }
  }

  if (extras.length === 0) return;
  await prisma.userNotification.deleteMany({
    where: { id: { in: extras } },
  });
}

async function notifyAuctionEnded(params: {
  userId: string;
  tenderId: string;
  tenderTitle: string;
}): Promise<void> {
  const lowest = await getAuctionLowestOffer(params.tenderId);
  const applicantsPath = ROUTES.tenderApplicants(params.tenderId);
  const title = escapeTelegramHtml(params.tenderTitle);
  const url = absoluteAppUrl(applicantsPath);

  const body = lowest
    ? `Մրցույթն ավարտվել է։ Ամենացածր առաջարկը՝ ${lowest.provider.name}, ${formatAmd(lowest.price)}։ Ընտրեք կատարողին։`
    : "Մրցույթն ավարտվել է։ Առաջարկներ չկան։";

  let text = `<b>Tend.am</b> — <b>մրցույթն ավարտվել է</b>\n\n`;
  text += `<b>${title}</b>\n\n`;
  text += escapeTelegramHtml(body);
  if (url) {
    text += `\n\n<a href="${escapeTelegramHtml(url)}">Ընտրել կատարողին</a>`;
  }

  await notifyUserById(params.userId, {
    telegramText: text,
    emailSubject: `Մրցույթն ավարտվել է՝ ${params.tenderTitle}`,
    emailTitle: "Մրցույթն ավարտվել է",
    emailPlainText: body,
    ctaLabel: lowest ? "Ընտրել կատարողին" : "Բացել մրցույթը",
    ctaUrl: url || absoluteAppUrl(ROUTES.tenderDetail(params.tenderId)) || undefined,
    inApp: {
      category: "PENDING",
      kind: NOTIFICATION_KINDS.AUCTION_ENDED,
      title: `Մրցույթն ավարտվել է՝ ${params.tenderTitle}`,
      body,
      href: lowest ? applicantsPath : ROUTES.tenderDetail(params.tenderId),
      tenderId: params.tenderId,
      bidId: lowest?.bidId,
    },
  });
}
