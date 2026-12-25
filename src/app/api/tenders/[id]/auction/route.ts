import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getAuctionPhase,
  resolveAuctionDurationMinutes,
} from "@/lib/auction-schedule";
import {
  getAuctionLowestPrice,
  getAuctionParticipantCount,
} from "@/lib/auction";
import {
  isTenderOpenForBids,
  isTenderOpenForRegistration,
  TENDER_BLOCKING_CONTRACT_STATUSES,
} from "@/lib/tender-open-for-bids";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: tenderId } = await context.params;
  const session = await getServerSession(authOptions);
  const now = new Date();

  const tender = await prisma.tender.findUnique({
    where: { id: tenderId },
    select: {
      id: true,
      title: true,
      status: true,
      clientId: true,
      startsAt: true,
      endsAt: true,
      awardedBidId: true,
      auctionDurationMinutes: true,
    },
  });

  if (!tender) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const viewerId = session?.user?.id ?? null;
  const isOwner = viewerId === tender.clientId;
  const viewerBid = viewerId
    ? await prisma.bid.findUnique({
        where: {
          tenderId_providerId: {
            tenderId,
            providerId: viewerId,
          },
        },
        select: { id: true },
      })
    : null;
  const canSeeAuction =
    tender.status === "ACTIVE" || isOwner || Boolean(viewerBid);
  if (!canSeeAuction) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const blockingContract = await prisma.tenderContract.findFirst({
    where: {
      tenderId,
      status: { in: [...TENDER_BLOCKING_CONTRACT_STATUSES] },
    },
    select: { id: true },
  });

  const phase = getAuctionPhase({
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    now,
  });

  const [lowestPrice, participantCount, myBid] = await Promise.all([
    phase === "live" || phase === "ended"
      ? getAuctionLowestPrice(tenderId)
      : Promise.resolve(null),
    getAuctionParticipantCount(tenderId),
    session?.user?.id
      ? prisma.bid.findUnique({
          where: {
            tenderId_providerId: {
              tenderId,
              providerId: session.user.id,
            },
          },
          select: {
            id: true,
            price: true,
            timelineDays: true,
            status: true,
          },
        })
      : Promise.resolve(null),
  ]);

  const gate = {
    status: tender.status,
    awardedBidId: tender.awardedBidId,
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    hasBlockingContract: Boolean(blockingContract),
    now,
  };

  return NextResponse.json({
    tenderId: tender.id,
    title: tender.title,
    phase,
    startsAt: tender.startsAt?.toISOString() ?? null,
    endsAt: tender.endsAt?.toISOString() ?? null,
    durationMinutes: resolveAuctionDurationMinutes({
      durationMinutes: tender.auctionDurationMinutes,
      startsAt: tender.startsAt,
      endsAt: tender.endsAt,
    }),
    lowestPrice,
    participantCount,
    myBid: myBid
      ? {
          id: myBid.id,
          price: Number(myBid.price),
          timelineDays: myBid.timelineDays,
          status: myBid.status,
        }
      : null,
    canRegister:
      Boolean(session?.user?.id) &&
      session?.user?.id !== tender.clientId &&
      !myBid &&
      isTenderOpenForRegistration(gate),
    canLower:
      Boolean(myBid) &&
      isTenderOpenForBids(gate) &&
      myBid?.status !== "REJECTED" &&
      myBid?.status !== "WITHDRAWN",
  });
}
