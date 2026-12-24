import type { Prisma, TenderStatus } from "@/generated/prisma/client";

export type TenderAdminStatusContext = {
  status: TenderStatus;
  startsAt: Date | null;
  endsAt: Date | null;
  auctionDurationMinutes?: number | null;
};

/** Side-effect fields when an admin assigns a tender status. */
export function buildTenderAdminStatusData(
  prev: TenderAdminStatusContext,
  next: TenderStatus,
): Prisma.TenderUpdateInput {
  const now = new Date();
  const data: Prisma.TenderUpdateInput = { status: next };

  if (next === "ACTIVE") {
    const durationMs =
      prev.auctionDurationMinutes && prev.auctionDurationMinutes > 0
        ? prev.auctionDurationMinutes * 60 * 1000
        : 14 * 24 * 60 * 60 * 1000;

    if (prev.startsAt && prev.startsAt.getTime() > now.getTime()) {
      data.startsAt = prev.startsAt;
      data.endsAt =
        prev.endsAt && prev.endsAt.getTime() > prev.startsAt.getTime()
          ? prev.endsAt
          : new Date(prev.startsAt.getTime() + durationMs);
    } else {
      const startsAt = prev.startsAt ?? now;
      data.startsAt = startsAt.getTime() > now.getTime() ? startsAt : now;
      const liveStart = data.startsAt instanceof Date ? data.startsAt : now;
      data.endsAt =
        prev.endsAt && prev.endsAt.getTime() > now.getTime()
          ? prev.endsAt
          : new Date(liveStart.getTime() + durationMs);
    }
  }

  if (next === "CANCELLED") {
    data.cancelledAt = now;
  } else if (prev.status === "CANCELLED") {
    data.cancelledAt = null;
  }

  if (next === "AWARDED") {
    data.awardedAt = now;
  }

  if (next === "COMPLETED") {
    data.completedAt = now;
  } else if (prev.status === "COMPLETED") {
    data.completedAt = null;
  }

  return data;
}
