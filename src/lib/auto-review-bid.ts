import { prisma } from "@/lib/prisma";
import { bidNeedsManualReview } from "@/lib/tender-risk-review";
import { notifyTenderOwnerNewBid } from "@/lib/tender-owner-new-bid-notify";
import { notifyProviderBidModerationApproved } from "@/lib/bid-moderation-approved-notify";

export async function finalizeNewBidVisibility(bidId: string) {
  const bid = await prisma.bid.findUnique({
    where: { id: bidId },
    select: {
      id: true,
      status: true,
      price: true,
      timelineDays: true,
      coverLetter: true,
      provider: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          createdAt: true,
          isVerified: true,
        },
      },
      tender: {
        select: {
          id: true,
          title: true,
          budgetMin: true,
          budgetMax: true,
          client: { select: { id: true } },
        },
      },
    },
  });

  if (!bid || bid.status !== "PENDING") {
    return bid?.status ?? null;
  }

  const [previousAcceptedOrShortlistedCount, rejectedBidCount] =
    await Promise.all([
      prisma.bid.count({
        where: {
          providerId: bid.provider.id,
          id: { not: bid.id },
          status: { in: ["SHORTLISTED", "ACCEPTED"] },
        },
      }),
      prisma.bid.count({
        where: {
          providerId: bid.provider.id,
          id: { not: bid.id },
          status: "REJECTED",
        },
      }),
    ]);

  const hold = bidNeedsManualReview({
    accountCreatedAt: bid.provider.createdAt,
    identityVerified: bid.provider.isVerified,
    previousAcceptedOrShortlistedCount,
    rejectedBidCount,
    price: Number(bid.price),
    budgetMin: bid.tender.budgetMin !== null ? Number(bid.tender.budgetMin) : null,
    budgetMax: bid.tender.budgetMax !== null ? Number(bid.tender.budgetMax) : null,
  });

  if (hold) {
    return "PENDING" as const;
  }

  await prisma.bid.update({
    where: { id: bid.id },
    data: { status: "SHORTLISTED" },
  });

  try {
    await notifyTenderOwnerNewBid({
      userId: bid.tender.client.id,
      tenderTitle: bid.tender.title,
      tenderId: bid.tender.id,
      providerDisplayName: bid.provider.name?.trim() || bid.provider.email,
      providerEmail: bid.provider.email,
      providerPhone: bid.provider.phone,
      priceAmd: Number(bid.price),
      timelineDays: bid.timelineDays ?? 1,
      coverLetter: bid.coverLetter,
    });
    await notifyProviderBidModerationApproved({
      userId: bid.provider.id,
      tenderTitle: bid.tender.title,
      tenderId: bid.tender.id,
    });
  } catch {
    /* non-blocking */
  }

  return "SHORTLISTED" as const;
}

export async function promoteEligiblePendingBids(tenderId: string) {
  const pending = await prisma.bid.findMany({
    where: { tenderId, status: "PENDING" },
    select: { id: true },
    take: 50,
  });
  for (const bid of pending) {
    await finalizeNewBidVisibility(bid.id);
  }
}
