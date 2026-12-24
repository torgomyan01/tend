import { prisma } from "@/lib/prisma";
import {
  getAuctionPhase,
  type AuctionPhase,
} from "@/lib/auction-schedule";

const ACTIVE_BID_STATUSES = ["PENDING", "SHORTLISTED", "ACCEPTED"] as const;

export type AuctionProviderPreview = {
  id: string;
  name: string;
  image: string | null;
};

export type AuctionLowestOffer = {
  bidId: string;
  price: number;
  timelineDays: number | null;
  provider: AuctionProviderPreview;
};

export type AuctionPriceEventItem = {
  id: string;
  price: number;
  createdAt: string;
  bidId: string;
  timelineDays: number | null;
  provider: AuctionProviderPreview;
};

export function auctionProviderDisplayName(provider: {
  name: string | null;
  companyName: string | null;
  accountType: string;
}): string {
  if (provider.accountType === "LEGAL_ENTITY" && provider.companyName?.trim()) {
    return provider.companyName.trim();
  }
  return provider.name?.trim() || "Մասնակից";
}

function toProviderPreview(provider: {
  id: string;
  name: string | null;
  companyName: string | null;
  accountType: string;
  image: string | null;
}): AuctionProviderPreview {
  return {
    id: provider.id,
    name: auctionProviderDisplayName(provider),
    image: provider.image,
  };
}

export async function getAuctionLowestPrice(
  tenderId: string,
): Promise<number | null> {
  const row = await prisma.bid.aggregate({
    where: {
      tenderId,
      status: { in: [...ACTIVE_BID_STATUSES] },
    },
    _min: { price: true },
  });
  return row._min.price != null ? Number(row._min.price) : null;
}

export async function getAuctionParticipantCount(
  tenderId: string,
): Promise<number> {
  return prisma.bid.count({
    where: {
      tenderId,
      status: { notIn: ["REJECTED", "WITHDRAWN"] },
    },
  });
}

export function auctionPhaseForTender(tender: {
  startsAt?: Date | null;
  endsAt?: Date | null;
}): AuctionPhase {
  return getAuctionPhase({
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
  });
}

export function auctionReviewOpen(tender: {
  startsAt?: Date | null;
  endsAt?: Date | null;
  now?: Date;
}): boolean {
  const phase = getAuctionPhase({
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    now: tender.now,
  });
  return phase === "ended" || phase === "unscheduled";
}

export function tenderAwaitsPerformerChoice(tender: {
  status: string;
  awardedBidId?: string | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  now?: Date;
}): boolean {
  return (
    tender.status === "ACTIVE" &&
    !tender.awardedBidId &&
    auctionReviewOpen(tender)
  );
}

export async function getAuctionLowestOffer(
  tenderId: string,
): Promise<AuctionLowestOffer | null> {
  const bid = await prisma.bid.findFirst({
    where: {
      tenderId,
      status: { in: [...ACTIVE_BID_STATUSES] },
    },
    orderBy: [{ price: "asc" }, { updatedAt: "asc" }],
    select: {
      id: true,
      price: true,
      timelineDays: true,
      provider: {
        select: {
          id: true,
          name: true,
          companyName: true,
          accountType: true,
          image: true,
        },
      },
    },
  });
  if (!bid) return null;
  return {
    bidId: bid.id,
    price: Number(bid.price),
    timelineDays: bid.timelineDays,
    provider: toProviderPreview(bid.provider),
  };
}

export async function getRecentAuctionPriceEvents(
  tenderId: string,
  take = 3,
): Promise<AuctionPriceEventItem[]> {
  const events = await prisma.bidPriceEvent.findMany({
    where: {
      bid: {
        tenderId,
        status: { notIn: ["REJECTED", "WITHDRAWN"] },
      },
    },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      price: true,
      createdAt: true,
      bid: {
        select: {
          id: true,
          timelineDays: true,
          provider: {
            select: {
              id: true,
              name: true,
              companyName: true,
              accountType: true,
              image: true,
            },
          },
        },
      },
    },
  });

  if (events.length > 0) {
    return events.map((event) => ({
      id: event.id,
      price: Number(event.price),
      createdAt: event.createdAt.toISOString(),
      bidId: event.bid.id,
      timelineDays: event.bid.timelineDays,
      provider: toProviderPreview(event.bid.provider),
    }));
  }

  const bids = await prisma.bid.findMany({
    where: {
      tenderId,
      status: { notIn: ["REJECTED", "WITHDRAWN"] },
    },
    orderBy: { updatedAt: "desc" },
    take,
    select: {
      id: true,
      price: true,
      timelineDays: true,
      updatedAt: true,
      provider: {
        select: {
          id: true,
          name: true,
          companyName: true,
          accountType: true,
          image: true,
        },
      },
    },
  });

  return bids.map((bid) => ({
    id: bid.id,
    price: Number(bid.price),
    createdAt: bid.updatedAt.toISOString(),
    bidId: bid.id,
    timelineDays: bid.timelineDays,
    provider: toProviderPreview(bid.provider),
  }));
}
