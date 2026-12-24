import type { Prisma } from "@/generated/prisma/client";

/** Contract statuses that mean a performer is already selected. */
export const TENDER_BLOCKING_CONTRACT_STATUSES = [
  "PENDING_CLIENT",
  "PENDING_PROVIDER",
  "ACCEPTED",
] as const;

/**
 * Public catalog / search: tenders still open for registration.
 * Upcoming auctions stay listed so providers can pay and wait for start.
 */
export function tenderOpenForBidsWhere(
  now: Date = new Date(),
): Prisma.TenderWhereInput {
  return {
    status: "ACTIVE",
    awardedBidId: null,
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    contracts: {
      none: {
        status: {
          in: [...TENDER_BLOCKING_CONTRACT_STATUSES],
        },
      },
    },
  };
}

type TenderGateParams = {
  status: string;
  awardedBidId?: string | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  hasBlockingContract: boolean;
  now?: Date;
};

function isActiveOpenTender(params: TenderGateParams): boolean {
  const now = params.now ?? new Date();
  if (params.status !== "ACTIVE") return false;
  if (params.awardedBidId) return false;
  if (params.hasBlockingContract) return false;
  if (params.endsAt && params.endsAt <= now) return false;
  return true;
}

/** Registration / entry fee: open from publish until the auction ends. */
export function isTenderOpenForRegistration(params: TenderGateParams): boolean {
  return isActiveOpenTender(params);
}

/** Live price competition: only between scheduled start and end. */
export function isTenderOpenForBids(params: TenderGateParams): boolean {
  if (!isActiveOpenTender(params)) return false;
  const now = params.now ?? new Date();
  if (params.startsAt && params.startsAt > now) return false;
  return true;
}
