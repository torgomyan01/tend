import {
  auctionProviderDisplayName,
  getAuctionParticipantCount,
} from "@/lib/auction";
import { absoluteAppUrl } from "@/lib/absolute-app-url";
import { formatAmd } from "@/lib/format";
import { notifyUserById } from "@/lib/notifications/notify-user";
import { NOTIFICATION_KINDS } from "@/lib/notifications/in-app";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import { escapeTelegramHtml } from "@/lib/telegram";

const STARTING_SOON_MS = 30 * 60 * 1000;
const ENDING_SOON_MS = 15 * 60 * 1000;
const AWAITING_CHOICE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const RHYTHM_KINDS = [
  NOTIFICATION_KINDS.AUCTION_STARTING_SOON,
  NOTIFICATION_KINDS.AUCTION_STARTED,
  NOTIFICATION_KINDS.AUCTION_ENDING_SOON,
  NOTIFICATION_KINDS.AUCTION_ENDED_WAITING,
] as const;

const inflight = new Map<string, Promise<void>>();

type RhythmKind = (typeof RHYTHM_KINDS)[number];

type RhythmTarget = {
  userId: string;
  tenderId: string;
  tenderTitle: string;
  role: "owner" | "provider";
  startsAt: Date | null;
  endsAt: Date | null;
};

export async function ensureAuctionRhythmNotifications(
  userId: string,
): Promise<void> {
  const pending = inflight.get(userId);
  if (pending) {
    await pending;
    return;
  }

  const run = ensureAuctionRhythmNotificationsOnce(userId).finally(() => {
    inflight.delete(userId);
  });
  inflight.set(userId, run);
  await run;
}

async function ensureAuctionRhythmNotificationsOnce(
  userId: string,
): Promise<void> {
  await collapseDuplicateRhythmNotifications(userId);

  const now = new Date();
  const targets = await loadRhythmTargets(userId, now);
  if (targets.length === 0) return;

  const existing = await prisma.userNotification.findMany({
    where: {
      userId,
      kind: { in: [...RHYTHM_KINDS] },
      tenderId: { in: targets.map((target) => target.tenderId) },
    },
    select: { kind: true, tenderId: true },
  });
  const sent = new Set(
    existing
      .filter((row) => row.tenderId)
      .map((row) => `${row.kind}:${row.tenderId}`),
  );

  for (const target of targets) {
    const kinds = kindsDue(target, now);
    for (const kind of kinds) {
      const key = `${kind}:${target.tenderId}`;
      if (sent.has(key)) continue;
      const duplicate = await prisma.userNotification.findFirst({
        where: { userId, kind, tenderId: target.tenderId },
        select: { id: true },
      });
      if (duplicate) {
        sent.add(key);
        continue;
      }
      await notifyRhythm(target, kind, now);
      sent.add(key);
    }
  }

  await collapseDuplicateRhythmNotifications(userId);
}

async function loadRhythmTargets(
  userId: string,
  now: Date,
): Promise<RhythmTarget[]> {
  const awaitingSince = new Date(now.getTime() - AWAITING_CHOICE_WINDOW_MS);
  const scheduleWindow = {
    OR: [{ endsAt: { gt: now } }, { endsAt: { gte: awaitingSince, lte: now } }],
  };

  const [owned, bids] = await Promise.all([
    prisma.tender.findMany({
      where: {
        clientId: userId,
        status: "ACTIVE",
        awardedBidId: null,
        startsAt: { not: null },
        endsAt: { not: null },
        ...scheduleWindow,
      },
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
      },
      take: 40,
    }),
    prisma.bid.findMany({
      where: {
        providerId: userId,
        status: { notIn: ["REJECTED", "WITHDRAWN"] },
        tender: {
          status: "ACTIVE",
          awardedBidId: null,
          clientId: { not: userId },
          startsAt: { not: null },
          endsAt: { not: null },
          ...scheduleWindow,
        },
      },
      select: {
        tender: {
          select: {
            id: true,
            title: true,
            startsAt: true,
            endsAt: true,
          },
        },
      },
      take: 40,
    }),
  ]);

  const targets: RhythmTarget[] = owned.map((tender) => ({
    userId,
    tenderId: tender.id,
    tenderTitle: tender.title,
    role: "owner",
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
  }));
  const seen = new Set(owned.map((tender) => tender.id));
  for (const bid of bids) {
    if (seen.has(bid.tender.id)) continue;
    seen.add(bid.tender.id);
    targets.push({
      userId,
      tenderId: bid.tender.id,
      tenderTitle: bid.tender.title,
      role: "provider",
      startsAt: bid.tender.startsAt,
      endsAt: bid.tender.endsAt,
    });
  }
  return targets;
}

function kindsDue(target: RhythmTarget, now: Date): RhythmKind[] {
  const kinds: RhythmKind[] = [];
  const startsAt = target.startsAt?.getTime() ?? null;
  const endsAt = target.endsAt?.getTime() ?? null;
  if (startsAt == null || endsAt == null) return kinds;

  const untilStart = startsAt - now.getTime();
  const untilEnd = endsAt - now.getTime();

  if (untilStart > 0 && untilStart <= STARTING_SOON_MS) {
    kinds.push(NOTIFICATION_KINDS.AUCTION_STARTING_SOON);
  }
  if (untilStart <= 0 && untilEnd > 0) {
    kinds.push(NOTIFICATION_KINDS.AUCTION_STARTED);
  }
  if (untilEnd > 0 && untilEnd <= ENDING_SOON_MS && untilStart <= 0) {
    kinds.push(NOTIFICATION_KINDS.AUCTION_ENDING_SOON);
  }
  if (untilEnd <= 0 && target.role === "provider") {
    kinds.push(NOTIFICATION_KINDS.AUCTION_ENDED_WAITING);
  }
  return kinds;
}

async function collapseDuplicateRhythmNotifications(
  userId: string,
): Promise<void> {
  const rows = await prisma.userNotification.findMany({
    where: {
      userId,
      kind: { in: [...RHYTHM_KINDS] },
      tenderId: { not: null },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, kind: true, tenderId: true },
  });

  const keep = new Set<string>();
  const extras: string[] = [];
  for (const row of rows) {
    if (!row.tenderId) continue;
    const key = `${row.kind}:${row.tenderId}`;
    if (keep.has(key)) extras.push(row.id);
    else keep.add(key);
  }
  if (extras.length === 0) return;
  await prisma.userNotification.deleteMany({
    where: { id: { in: extras } },
  });
}

function minutesLeft(targetMs: number, now: Date): number {
  return Math.max(1, Math.ceil((targetMs - now.getTime()) / 60_000));
}

async function notifyRhythm(
  target: RhythmTarget,
  kind: RhythmKind,
  now: Date,
): Promise<void> {
  const participantCount = await getAuctionParticipantCount(target.tenderId);
  const copy = rhythmCopy(target, kind, now, participantCount);
  const title = escapeTelegramHtml(target.tenderTitle);
  const url = absoluteAppUrl(copy.href);

  let text = `<b>Tend.am</b> — <b>${escapeTelegramHtml(copy.telegramHeadline)}</b>\n\n`;
  text += `<b>${title}</b>\n\n`;
  text += escapeTelegramHtml(copy.body);
  if (url) {
    text += `\n\n<a href="${escapeTelegramHtml(url)}">${escapeTelegramHtml(copy.ctaLabel)}</a>`;
  }

  await notifyUserById(target.userId, {
    telegramText: text,
    emailSubject: copy.title,
    emailTitle: copy.emailTitle,
    emailPlainText: copy.body,
    ctaLabel: copy.ctaLabel,
    ctaUrl: url || undefined,
    inApp: {
      category: copy.category,
      kind,
      title: copy.title,
      body: copy.body,
      href: copy.href,
      tenderId: target.tenderId,
    },
  });
}

function rhythmCopy(
  target: RhythmTarget,
  kind: RhythmKind,
  now: Date,
  participantCount: number,
): {
  title: string;
  body: string;
  href: string;
  ctaLabel: string;
  telegramHeadline: string;
  emailTitle: string;
  category: "PENDING" | "INFO";
} {
  const ownerHref =
    kind === NOTIFICATION_KINDS.AUCTION_ENDED_WAITING
      ? ROUTES.tenderApplicants(target.tenderId)
      : ROUTES.tenderDetail(target.tenderId);
  const providerHref =
    kind === NOTIFICATION_KINDS.AUCTION_ENDED_WAITING
      ? ROUTES.tenderDetail(target.tenderId)
      : ROUTES.tenderAuction(target.tenderId);
  const href = target.role === "owner" ? ownerHref : providerHref;
  const participants =
    participantCount === 1
      ? "1 մասնակից"
      : `${participantCount} մասնակից`;

  if (kind === NOTIFICATION_KINDS.AUCTION_STARTING_SOON) {
    const mins = minutesLeft(target.startsAt!.getTime(), now);
    const body =
      target.role === "owner"
        ? `Ձեր մրցույթը կսկսվի մոտ ${mins} րոպեից։ Հիմա ${participants}։`
        : `Մրցույթը կսկսվի մոտ ${mins} րոպեից։ Պատրաստ եղեք մտնել սենյակ։`;
    return {
      title: `Շուտով կսկսվի՝ ${target.tenderTitle}`,
      body,
      href,
      ctaLabel: target.role === "owner" ? "Բացել մրցույթը" : "Բացել սենյակը",
      telegramHeadline: "մրցույթը շուտով կսկսվի",
      emailTitle: "Մրցույթը շուտով կսկսվի",
      category: "INFO",
    };
  }

  if (kind === NOTIFICATION_KINDS.AUCTION_STARTED) {
    const body =
      target.role === "owner"
        ? `Մրցույթը սկսվել է։ Հիմա ${participants}։ Հետևեք ընթացիկ նվազագույն գնին։`
        : "Մրցույթը սկսվել է։ Մտեք սենյակ և կարող եք իջեցնել ձեր գինը։";
    return {
      title: `Մրցույթը սկսվել է՝ ${target.tenderTitle}`,
      body,
      href,
      ctaLabel: target.role === "owner" ? "Դիտել ընթացքը" : "Մտնել սենյակ",
      telegramHeadline: "մրցույթը սկսվել է",
      emailTitle: "Մրցույթը սկսվել է",
      category: target.role === "provider" ? "PENDING" : "INFO",
    };
  }

  if (kind === NOTIFICATION_KINDS.AUCTION_ENDING_SOON) {
    const mins = minutesLeft(target.endsAt!.getTime(), now);
    const body =
      target.role === "owner"
        ? `Մրցույթի ավարտին մնացել է մոտ ${mins} րոպե։ Հիմա ${participants}։`
        : `Մրցույթի ավարտին մնացել է մոտ ${mins} րոպե։ Եթե ցանկանում եք, կարող եք իջեցնել գինը։`;
    return {
      title: `Շուտով կավարտվի՝ ${target.tenderTitle}`,
      body,
      href,
      ctaLabel: target.role === "owner" ? "Դիտել ընթացքը" : "Մտնել սենյակ",
      telegramHeadline: "մրցույթը շուտով կավարտվի",
      emailTitle: "Մրցույթը շուտով կավարտվի",
      category: "PENDING",
    };
  }

  return {
    title: `Մրցույթն ավարտվել է՝ ${target.tenderTitle}`,
    body: "Մրցույթն ավարտվել է։ Սպասեք պատվիրատուի ընտրությանը։",
    href,
    ctaLabel: "Բացել մրցույթը",
    telegramHeadline: "մրցույթն ավարտվել է",
    emailTitle: "Մրցույթն ավարտվել է",
    category: "INFO",
  };
}

export async function notifyOwnerAuctionPriceLowered(params: {
  userId: string;
  tenderId: string;
  tenderTitle: string;
  providerName: string;
  priceAmd: number;
}): Promise<void> {
  const applicantsPath = ROUTES.tenderDetail(params.tenderId);
  const title = escapeTelegramHtml(params.tenderTitle);
  const name = escapeTelegramHtml(params.providerName);
  const price = escapeTelegramHtml(formatAmd(params.priceAmd));
  const url = absoluteAppUrl(applicantsPath);
  const body = `${params.providerName}-ը իջեցրեց գինը։ Նոր նվազագույնը՝ ${formatAmd(params.priceAmd)}։`;

  let text = `<b>Tend.am</b> — <b>նոր նվազագույն գին</b>\n\n`;
  text += `<b>${title}</b>\n\n`;
  text += `${name}՝ ${price}`;
  if (url) {
    text += `\n\n<a href="${escapeTelegramHtml(url)}">Դիտել ընթացքը</a>`;
  }

  await notifyUserById(params.userId, {
    telegramText: text,
    emailSubject: `Նոր նվազագույն գին՝ ${params.tenderTitle}`,
    emailTitle: "Նոր նվազագույն գին",
    emailPlainText: body,
    ctaLabel: "Դիտել ընթացքը",
    ctaUrl: url || undefined,
    inApp: {
      category: "INFO",
      kind: NOTIFICATION_KINDS.AUCTION_PRICE_LOWERED,
      title: `Նոր նվազագույն գին՝ ${params.tenderTitle}`,
      body,
      href: applicantsPath,
      tenderId: params.tenderId,
    },
  });
}

export async function notifyOwnerAuctionPriceLoweredByProvider(params: {
  clientId: string;
  providerId: string;
  tenderId: string;
  tenderTitle: string;
  priceAmd: number;
}): Promise<void> {
  const provider = await prisma.user.findUnique({
    where: { id: params.providerId },
    select: { name: true, companyName: true, accountType: true },
  });
  await notifyOwnerAuctionPriceLowered({
    userId: params.clientId,
    tenderId: params.tenderId,
    tenderTitle: params.tenderTitle,
    providerName: provider
      ? auctionProviderDisplayName(provider)
      : "Մասնակից",
    priceAmd: params.priceAmd,
  });
}
