import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getAuctionLowestOffer,
  getAuctionLowestPrice,
  getAuctionParticipantCount,
  getRecentAuctionPriceEvents,
  tenderAwaitsPerformerChoice,
} from "@/lib/auction";
import { getAuctionPhase } from "@/lib/auction-schedule";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: tenderId } = await context.params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  const tender = await prisma.tender.findUnique({
    where: { id: tenderId },
    select: {
      id: true,
      clientId: true,
      status: true,
      startsAt: true,
      endsAt: true,
      awardedBidId: true,
    },
  });
  if (!tender) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  if (tender.clientId !== session.user.id) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const now = new Date();
  const phase = getAuctionPhase({
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    now,
  });
  const showLowestNumber = phase === "live" || phase === "ended";
  const revealLowestOffer = tenderAwaitsPerformerChoice({
    status: tender.status,
    awardedBidId: tender.awardedBidId,
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    now,
  });

  const [participantCount, lowestPrice, lowestOffer, recentEvents] =
    await Promise.all([
      getAuctionParticipantCount(tenderId),
      showLowestNumber ? getAuctionLowestPrice(tenderId) : Promise.resolve(null),
      revealLowestOffer
        ? getAuctionLowestOffer(tenderId)
        : Promise.resolve(null),
      getRecentAuctionPriceEvents(tenderId, 3),
    ]);

  return NextResponse.json({
    tenderId: tender.id,
    phase,
    participantCount,
    lowestPrice,
    lowestOffer,
    recentEvents,
    awaitsChoice: revealLowestOffer,
  });
}
