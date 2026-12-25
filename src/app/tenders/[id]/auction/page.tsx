import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { TenderAuctionRoom } from "@/components/tender-auction-room";
import { TenderLikeButton } from "@/components/tender-like-button";
import { ensureUserAuctionNotifications } from "@/lib/auction-live-notify";
import { authOptions } from "@/lib/auth";
import {
  getAuctionPhase,
  resolveAuctionDurationMinutes,
} from "@/lib/auction-schedule";
import {
  getAuctionLowestPrice,
  getAuctionParticipantCount,
} from "@/lib/auction";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import { NOINDEX_NOFOLLOW } from "@/lib/seo/site";
import {
  isTenderOpenForBids,
  isTenderOpenForRegistration,
  TENDER_BLOCKING_CONTRACT_STATUSES,
} from "@/lib/tender-open-for-bids";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const tender = await prisma.tender.findUnique({
    where: { id },
    select: { title: true, status: true },
  });
  const title =
    tender?.status === "ACTIVE"
      ? `Մրցույթի սենյակ՝ ${tender.title}`
      : "Մրցույթի սենյակ";
  return {
    title,
    robots: NOINDEX_NOFOLLOW,
  };
}

export default async function TenderAuctionPage({ params }: Props) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  const auctionPath = ROUTES.tenderAuction(id);

  if (!session?.user?.id) {
    redirect(`${ROUTES.login}?callbackUrl=${encodeURIComponent(auctionPath)}`);
  }

  const tender = await prisma.tender.findUnique({
    where: { id },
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
  if (!tender) notFound();

  const viewerId = session.user.id;
  await ensureUserAuctionNotifications(viewerId);
  if (tender.clientId === viewerId) {
    redirect(ROUTES.tenderDetail(tender.id));
  }

  const now = new Date();
  const blockingContract = await prisma.tenderContract.findFirst({
    where: {
      tenderId: tender.id,
      status: { in: [...TENDER_BLOCKING_CONTRACT_STATUSES] },
    },
    select: { id: true },
  });
  const gate = {
    status: tender.status,
    awardedBidId: tender.awardedBidId,
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    hasBlockingContract: Boolean(blockingContract),
    now,
  };

  const [myBid, likedCount] = await Promise.all([
    prisma.bid.findUnique({
      where: {
        tenderId_providerId: { tenderId: tender.id, providerId: viewerId },
      },
      select: {
        id: true,
        price: true,
        timelineDays: true,
        status: true,
      },
    }),
    prisma.tenderLike.count({
      where: { userId: viewerId, tenderId: tender.id },
    }),
  ]);

  if (!myBid && isTenderOpenForRegistration(gate)) {
    redirect(ROUTES.tenderApply(tender.id));
  }

  if (!myBid && !isTenderOpenForRegistration(gate)) {
    redirect(ROUTES.tenderDetail(tender.id));
  }

  const phase = getAuctionPhase({
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    now,
  });
  const [lowestPrice, participantCount] = await Promise.all([
    phase === "live" || phase === "ended"
      ? getAuctionLowestPrice(tender.id)
      : Promise.resolve(null),
    getAuctionParticipantCount(tender.id),
  ]);

  return (
    <div className="min-h-screen bg-[#f7f4ee] text-slate-950">
      <SiteHeader />
      <main className="pb-16 pt-4">
        <div className="site-container">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href={ROUTES.tenderDetail(tender.id)}
              className="inline-flex items-center gap-2 text-sm font-black text-slate-600 transition hover:text-slate-950 focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Վերադառնալ մրցույթին
            </Link>
            <div className="flex items-center gap-2">
              <Link
                href={ROUTES.registeredTenders}
                className="inline-flex min-h-11 items-center rounded-full bg-white px-4 py-2 text-sm font-black text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Հերթագրված մրցույթներ
              </Link>
              <TenderLikeButton
                tenderId={tender.id}
                initialLiked={likedCount > 0}
                isAuthenticated
                loginHref={`${ROUTES.login}?callbackUrl=${encodeURIComponent(auctionPath)}`}
                tenderTitle={tender.title}
              />
            </div>
          </div>
          <TenderAuctionRoom
            tenderId={tender.id}
            serverNow={now.getTime()}
            initial={{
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
              canRegister: false,
              canLower:
                Boolean(myBid) &&
                isTenderOpenForBids(gate) &&
                myBid?.status !== "REJECTED" &&
                myBid?.status !== "WITHDRAWN",
            }}
          />
        </div>
      </main>
    </div>
  );
}
