import { prisma } from "@/lib/prisma";
import { tenderNeedsManualReview } from "@/lib/tender-risk-review";
import { notifyAdminsTenderAwaitingReview } from "@/lib/tender-review-notify-admins";
import { notifyInterestedUsersNewPublishedTender } from "@/lib/tender-sector-subscribers-notify";

export async function resolvePublishStatus(
  userId: string,
  excludeTenderId?: string,
): Promise<{
  status: "ACTIVE" | "REVIEW";
  startsAt: Date | null;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true, isVerified: true },
  });
  if (!user) {
    return { status: "REVIEW", startsAt: null };
  }

  const previousPublishedCount = await prisma.tender.count({
    where: {
      clientId: userId,
      ...(excludeTenderId ? { id: { not: excludeTenderId } } : {}),
      status: { in: ["ACTIVE", "REVIEW", "AWARDED", "COMPLETED", "EXPIRED_UNAWARDED"] },
    },
  });

  const needsReview = tenderNeedsManualReview({
    accountCreatedAt: user.createdAt,
    identityVerified: user.isVerified,
    previousPublishedCount,
  });

  if (needsReview) {
    return { status: "REVIEW", startsAt: null };
  }

  return { status: "ACTIVE", startsAt: null };
}

export async function afterTenderPublished(params: {
  tenderId: string;
  tenderTitle: string;
  status: "ACTIVE" | "REVIEW";
  publisherUserId: string;
  category: string;
  service: string;
  city: string | null;
  clientName: string;
  clientEmail: string;
}) {
  if (params.status === "REVIEW") {
    try {
      await notifyAdminsTenderAwaitingReview({
        tenderId: params.tenderId,
        tenderTitle: params.tenderTitle,
        category: params.category,
        service: params.service,
        city: params.city,
        clientName: params.clientName,
        clientEmail: params.clientEmail,
      });
    } catch {
      /* non-blocking */
    }
    return;
  }

  try {
    await notifyInterestedUsersNewPublishedTender({
      tenderId: params.tenderId,
      tenderTitle: params.tenderTitle,
      publisherUserId: params.publisherUserId,
    });
  } catch {
    /* non-blocking */
  }
}
