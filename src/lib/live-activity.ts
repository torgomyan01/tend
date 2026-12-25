import { getAuctionPhase } from "@/lib/auction-schedule";
import type { LiveActivityItem, LiveActivityPhase } from "@/lib/live-activity-copy";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";

const ACTIVE_BID_STATUSES = ["PENDING", "SHORTLISTED", "ACCEPTED"] as const;
const AWAITING_CHOICE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const PHASE_ORDER: Record<LiveActivityPhase, number> = {
  live: 0,
  awaiting_choice: 1,
  upcoming: 2,
};

function toPhase(
  startsAt: Date | null,
  endsAt: Date | null,
  now: Date,
): LiveActivityPhase | null {
  const phase = getAuctionPhase({ startsAt, endsAt, now });
  if (phase === "upcoming" || phase === "live") return phase;
  if (phase === "ended") return "awaiting_choice";
  return null;
}

function ownerHref(tenderId: string, phase: LiveActivityPhase): string {
  return phase === "awaiting_choice"
    ? ROUTES.tenderApplicants(tenderId)
    : ROUTES.tenderDetail(tenderId);
}

function providerHref(tenderId: string, phase: LiveActivityPhase): string {
  return phase === "awaiting_choice"
    ? ROUTES.tenderDetail(tenderId)
    : ROUTES.tenderAuction(tenderId);
}

async function loadTenderStats(tenderIds: string[]): Promise<{
  counts: Map<string, number>;
  lowest: Map<string, number>;
}> {
  const counts = new Map<string, number>();
  const lowest = new Map<string, number>();
  if (tenderIds.length === 0) return { counts, lowest };

  const [countRows, lowestRows] = await Promise.all([
    prisma.bid.groupBy({
      by: ["tenderId"],
      where: {
        tenderId: { in: tenderIds },
        status: { notIn: ["REJECTED", "WITHDRAWN"] },
      },
      _count: { _all: true },
    }),
    prisma.bid.groupBy({
      by: ["tenderId"],
      where: {
        tenderId: { in: tenderIds },
        status: { in: [...ACTIVE_BID_STATUSES] },
      },
      _min: { price: true },
    }),
  ]);

  for (const row of countRows) {
    counts.set(row.tenderId, row._count._all);
  }
  for (const row of lowestRows) {
    if (row._min.price != null) {
      lowest.set(row.tenderId, Number(row._min.price));
    }
  }
  return { counts, lowest };
}

function sortLiveActivity(items: LiveActivityItem[]): LiveActivityItem[] {
  return [...items].sort((a, b) => {
    const phaseDiff = PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase];
    if (phaseDiff !== 0) return phaseDiff;
    const aTime = new Date(
      a.phase === "upcoming" ? (a.startsAt ?? a.endsAt ?? 0) : (a.endsAt ?? 0),
    ).getTime();
    const bTime = new Date(
      b.phase === "upcoming" ? (b.startsAt ?? b.endsAt ?? 0) : (b.endsAt ?? 0),
    ).getTime();
    return aTime - bTime;
  });
}

/**
 * Օգտատիրոջ ընթացիկ մրցույթները՝ պատվիրատու և մասնակից։
 * Ցույց է տալիս միայն իրական վիճակը՝ մեկնարկ, կենդանի ընթացք, ընտրության սպասում։
 */
export async function findLiveActivityForUser(
  userId: string,
  now: Date = new Date(),
): Promise<LiveActivityItem[]> {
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
          ...scheduleWindow,
        },
      },
      select: {
        price: true,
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

  const tenderIds = [
    ...new Set([
      ...owned.map((tender) => tender.id),
      ...bids.map((bid) => bid.tender.id),
    ]),
  ];
  const stats = await loadTenderStats(tenderIds);
  const items: LiveActivityItem[] = [];
  const seen = new Set<string>();

  for (const tender of owned) {
    const phase = toPhase(tender.startsAt, tender.endsAt, now);
    if (!phase) continue;
    seen.add(tender.id);
    items.push({
      id: tender.id,
      title: tender.title,
      role: "owner",
      phase,
      startsAt: tender.startsAt?.toISOString() ?? null,
      endsAt: tender.endsAt?.toISOString() ?? null,
      href: ownerHref(tender.id, phase),
      participantCount: stats.counts.get(tender.id) ?? 0,
      lowestPrice: stats.lowest.get(tender.id) ?? null,
      myPrice: null,
    });
  }

  for (const bid of bids) {
    if (seen.has(bid.tender.id)) continue;
    const phase = toPhase(bid.tender.startsAt, bid.tender.endsAt, now);
    if (!phase) continue;
    seen.add(bid.tender.id);
    items.push({
      id: bid.tender.id,
      title: bid.tender.title,
      role: "provider",
      phase,
      startsAt: bid.tender.startsAt?.toISOString() ?? null,
      endsAt: bid.tender.endsAt?.toISOString() ?? null,
      href: providerHref(bid.tender.id, phase),
      participantCount: stats.counts.get(bid.tender.id) ?? 0,
      lowestPrice: stats.lowest.get(bid.tender.id) ?? null,
      myPrice: Number(bid.price),
    });
  }

  return sortLiveActivity(items);
}
