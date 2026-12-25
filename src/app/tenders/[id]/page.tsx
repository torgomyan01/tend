import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  FileDown,
  MapPin,
  Pencil,
  Phone,
  Send,
  Trophy,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { TenderApplicantTeasers } from "@/components/tender-applicant-teasers";
import { TenderAwardLifecyclePanel } from "@/components/tender-award-lifecycle-panel";
import { TenderComplaintModal } from "@/components/tender-complaint-modal";
import { SeoBreadcrumbs } from "@/components/seo-breadcrumbs";
import { TenderDetailImageGallery } from "@/components/tender-detail-image-gallery";
import { TenderEndsCountdown } from "@/components/tender-ends-countdown";
import { TenderLiveStats } from "@/components/tender-live-stats";
import { TenderOwnerAuctionBoard } from "@/components/tender-owner-auction-board";
import { TenderLikeButton } from "@/components/tender-like-button";
import { SiteHeader } from "@/components/site-header";
import { JsonLd } from "@/components/json-ld";
import type { AccountTypeValue } from "@/lib/account-type";
import { authOptions } from "@/lib/auth";
import { computeBidFee } from "@/lib/bid-fee";
import { tenderApplyMockCookieName } from "@/lib/tender-apply-mock-cookie";
import { formatAmd, formatDateTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import {
  breadcrumbList,
  tenderService,
} from "@/lib/seo/json-ld";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { NOINDEX_FOLLOW } from "@/lib/seo/site";
import { plainTextSnippet } from "@/lib/seo/truncate";
import { TENDER_STATUS_BADGE, TENDER_STATUS_LABEL } from "@/lib/tender-status";
import { isTenderOpenForRegistration } from "@/lib/tender-open-for-bids";
import { getAuctionPhase } from "@/lib/auction-schedule";
import {
  getAuctionLowestOffer,
  getAuctionLowestPrice,
  getAuctionParticipantCount,
  getRecentAuctionPriceEvents,
  tenderAwaitsPerformerChoice,
} from "@/lib/auction";
import { ensureUserAuctionNotifications } from "@/lib/auction-live-notify";
import { expireOverdueTenderContracts } from "@/lib/contract-expiry";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const tender = await prisma.tender.findUnique({
    where: { id },
    select: {
      title: true,
      description: true,
      status: true,
      city: true,
      category: true,
      images: {
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { url: true },
      },
    },
  });
  if (!tender) {
    return buildPageMetadata({
      title: "Մրցույթ չի գտնվել",
      path: ROUTES.tenders,
      robots: NOINDEX_FOLLOW,
    });
  }

  const isPublic = tender.status === "ACTIVE";
  if (!isPublic) {
    return buildPageMetadata({
      title: "Մրցույթ",
      path: ROUTES.tenderDetail(id),
      robots: NOINDEX_FOLLOW,
    });
  }

  const cityBit = tender.city ? ` · ${tender.city}` : "";
  const description = plainTextSnippet(
    `Մրցույթ՝ ${tender.title}. ${tender.category}${cityBit}. ${tender.description}`,
  );
  const imageUrl = tender.images[0]?.url;
  const titleExtra = [tender.category, tender.city].filter(Boolean).join(" · ");
  const seoTitle = titleExtra
    ? `${tender.title} · ${titleExtra}`
    : tender.title;

  return buildPageMetadata({
    title: seoTitle,
    description,
    path: ROUTES.tenderDetail(id),
    ogType: "article",
    images: imageUrl
      ? [{ url: imageUrl, alt: tender.title }]
      : undefined,
  });
}

export default async function TenderDetailPage({ params }: Props) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  await expireOverdueTenderContracts(id);
  const tender = await prisma.tender.findUnique({
    where: { id },
    include: {
      images: { orderBy: { sortOrder: "asc" } },
      documents: { orderBy: { sortOrder: "asc" } },
      selectedServices: { orderBy: { sortOrder: "asc" } },
      client: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          accountType: true,
          companyName: true,
        },
      },
      locality: { select: { name: true } },
      _count: { select: { bids: true } },
      awardedBid: {
        select: {
          id: true,
          price: true,
          timelineDays: true,
          providerId: true,
          provider: {
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
            },
          },
        },
      },
    },
  });

  if (!tender) {
    notFound();
  }

  const isOwner = session?.user?.id === tender.clientId;
  if (session?.user?.id) {
    await ensureUserAuctionNotifications(session.user.id);
  }
  const canEditTender =
    isOwner &&
    (tender.status === "DRAFT" ||
      tender.status === "REVIEW" ||
      (tender.status === "ACTIVE" && tender._count.bids === 0));
  const providerId = session?.user?.id;
  const awardedProviderId = tender.awardedBid?.providerId ?? null;
  const isWinner = Boolean(
    providerId && awardedProviderId !== null && awardedProviderId === providerId,
  );

  const existingBid = providerId
    ? await prisma.bid.findUnique({
        where: {
          tenderId_providerId: {
            tenderId: tender.id,
            providerId,
          },
        },
        select: {
          id: true,
          ownerContactSharedAt: true,
          bidFeeAmount: true,
          bidFeeRefundedAt: true,
          bidFeeRefundedAmount: true,
          bidFeeRefundReason: true,
          price: true,
        },
      })
    : null;
  const isParticipant = Boolean(existingBid);

  const canViewTender =
    tender.status === "ACTIVE" ||
    isOwner ||
    (isParticipant &&
      tender.status !== "DRAFT" &&
      tender.status !== "REVIEW");

  if (!canViewTender) {
    notFound();
  }

  const viewerEligibleForPatronContact = Boolean(
    providerId &&
      !isOwner &&
      (tender.status === "ACTIVE" ||
        ((tender.status === "AWARDED" || tender.status === "COMPLETED") &&
          isWinner)),
  );

  const tenderReviewsRaw =
    tender.status === "COMPLETED"
      ? await prisma.review.findMany({
          where: { tenderId: tender.id },
          select: {
            reviewerId: true,
            revieweeId: true,
            rating: true,
            comment: true,
            createdAt: true,
            moderationStatus: true,
          },
        })
      : [];

  const pendingContractRow =
    tender.status === "ACTIVE" && !tender.awardedBidId
      ? await prisma.tenderContract.findFirst({
          where: {
            tenderId: tender.id,
            status: { in: ["PENDING_CLIENT", "PENDING_PROVIDER"] },
          },
          select: {
            id: true,
            bidId: true,
            bid: { select: { providerId: true } },
            conversation: { select: { id: true } },
          },
        })
      : null;

  const pendingContract = pendingContractRow
    ? {
        id: pendingContractRow.id,
        bidId: pendingContractRow.bidId,
        providerId: pendingContractRow.bid.providerId,
        conversationId: pendingContractRow.conversation?.id ?? null,
      }
    : null;

  const isProposedProvider = Boolean(
    providerId &&
      pendingContract &&
      pendingContract.providerId === providerId,
  );

  let applicantPreviewBids: {
    id: string;
    coverLetter: string;
    provider: {
      name: string | null;
      accountType: AccountTypeValue;
    };
  }[] = [];
  let visibleApplicantCount = 0;

  if (tender.status === "ACTIVE") {
    const [previewRows, previewCount] = await Promise.all([
      prisma.bid.findMany({
        where: {
          tenderId: tender.id,
          status: { notIn: ["REJECTED", "WITHDRAWN"] },
        },
        orderBy: { createdAt: "desc" },
        take: 9,
        select: {
          id: true,
          coverLetter: true,
          provider: {
            // No image URL — public teasers use initials only (blur is bypassable).
            select: { name: true, accountType: true },
          },
        },
      }),
      prisma.bid.count({
        where: {
          tenderId: tender.id,
          status: { notIn: ["REJECTED", "WITHDRAWN"] },
        },
      }),
    ]);
    applicantPreviewBids = previewRows.map((row) => ({
      ...row,
      provider: {
        ...row.provider,
        accountType: row.provider.accountType as AccountTypeValue,
      },
    }));
    visibleApplicantCount = previewCount;
  }

  const tenderReviews = tenderReviewsRaw.map((r) => ({
    reviewerId: r.reviewerId,
    revieweeId: r.revieweeId,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt.toISOString(),
    moderationStatus: r.moderationStatus,
  }));

  const hasExistingBid = Boolean(existingBid);
  const contactSharedWithMe = Boolean(existingBid?.ownerContactSharedAt);
  const bidFeeRefundInfo =
    existingBid?.bidFeeRefundedAt && existingBid.bidFeeRefundedAmount
      ? {
          amount: Number(existingBid.bidFeeRefundedAmount),
          reason: existingBid.bidFeeRefundReason ?? "TENDER_CANCELLED",
        }
      : null;

  const patronPhoneForViewer =
    viewerEligibleForPatronContact &&
    contactSharedWithMe
      ? (
          await prisma.user.findUnique({
            where: { id: tender.clientId },
            select: { phone: true },
          })
        )?.phone?.trim() ?? null
      : null;

  const cookieStore = await cookies();
  const mockApplyCookieValue =
    providerId && !isOwner && tender.status === "ACTIVE"
      ? cookieStore.get(
          tenderApplyMockCookieName(tender.id, providerId),
        )?.value
      : undefined;
  const hasMockApplyCookie = mockApplyCookieValue === "1";
  const cannotApplyAgain = hasExistingBid || hasMockApplyCookie;

  const placeLabel =
    tender.locality?.name?.trim() ||
    tender.city?.trim() ||
    null;

  const budgetText =
    tender.budgetMin || tender.budgetMax
      ? `${formatAmd(Number(tender.budgetMin ?? 0))} – ${formatAmd(
          Number(tender.budgetMax ?? tender.budgetMin ?? 0),
        )}`
      : "Նշված չէ";

  const servicesToShow =
    tender.selectedServices.length > 0
      ? tender.selectedServices
      : [
          {
            id: `${tender.id}-fallback-service`,
            category: tender.category,
            service: tender.service,
          },
        ];

  const client = tender.client;
  const clientDisplayName =
    client.accountType === "LEGAL_ENTITY" && client.companyName?.trim()
      ? client.companyName.trim()
      : client.name?.trim() || "Պատվիրատու";
  const winnerDisplayName =
    tender.awardedBid?.provider.name?.trim() ||
    tender.awardedBid?.provider.email ||
    "Կատարող";

  /** Identity stays private until the patron shares contact with this bidder. */
  const revealPatronIdentity = isOwner || contactSharedWithMe;

  const showParticipateCta =
    !isOwner &&
    isTenderOpenForRegistration({
      status: tender.status,
      awardedBidId: tender.awardedBidId,
      startsAt: tender.startsAt,
      endsAt: tender.endsAt,
      hasBlockingContract: Boolean(pendingContract),
    });
  const auctionPhase = getAuctionPhase({
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
  });
  const lowestPrice =
    auctionPhase === "live" || auctionPhase === "ended"
      ? await getAuctionLowestPrice(tender.id)
      : null;
  const ownerWatch = isOwner
    ? await Promise.all([
        getAuctionParticipantCount(tender.id),
        getRecentAuctionPriceEvents(tender.id, 3),
        tenderAwaitsPerformerChoice({
          status: tender.status,
          awardedBidId: tender.awardedBidId,
          startsAt: tender.startsAt,
          endsAt: tender.endsAt,
        })
          ? getAuctionLowestOffer(tender.id)
          : Promise.resolve(null),
      ]).then(([participantCount, recentEvents, lowestOffer]) => ({
        phase: auctionPhase,
        participantCount,
        lowestPrice,
        lowestOffer,
        recentEvents,
        awaitsChoice: tenderAwaitsPerformerChoice({
          status: tender.status,
          awardedBidId: tender.awardedBidId,
          startsAt: tender.startsAt,
          endsAt: tender.endsAt,
        }),
      }))
    : null;

  const tenderEndsAtMs = tender.endsAt?.getTime() ?? null;
  const initialCountdownRemainingMs =
    tenderEndsAtMs !== null && !Number.isNaN(tenderEndsAtMs)
      ? tenderEndsAtMs - Date.now()
      : null;

  const computedBidFee = computeBidFee({
    budgetMin:
      tender.budgetMin !== null && tender.budgetMin !== undefined
        ? Number(tender.budgetMin)
        : null,
    budgetMax:
      tender.budgetMax !== null && tender.budgetMax !== undefined
        ? Number(tender.budgetMax)
        : null,
    category: tender.category,
    endsAt: tender.endsAt,
  });
  const isAuthenticated = Boolean(session?.user?.id);
  const viewerId = session?.user?.id ?? null;
  const loginHref = `${ROUTES.login}?callbackUrl=${encodeURIComponent(
    showParticipateCta && !cannotApplyAgain
      ? ROUTES.tenderApply(tender.id)
      : cannotApplyAgain
        ? ROUTES.tenderAuction(tender.id)
        : ROUTES.tenderDetail(tender.id),
  )}`;

  const initialLiked = viewerId
    ? (await prisma.tenderLike.count({
        where: { userId: viewerId, tenderId: tender.id },
      })) > 0
    : false;

  const freeBidsRemaining = viewerId
    ? (() => {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        return prisma.bid
          .count({
            where: {
              providerId: viewerId,
              bidFeeAmount: 0,
              createdAt: { gte: monthStart },
            },
          })
          .then((used) => Math.max(2 - used, 0));
      })()
    : Promise.resolve(0);
  const resolvedFreeRemaining = await freeBidsRemaining;
  const bidFee = resolvedFreeRemaining > 0 ? 0 : computedBidFee;

  return (
    <div className="min-h-screen bg-[#f7f4ee] text-slate-950">
      {tender.status === "ACTIVE" ? (
        <JsonLd
          data={[
            tenderService({
              id: tender.id,
              title: tender.title,
              description: plainTextSnippet(tender.description, 300),
              path: ROUTES.tenderDetail(tender.id),
              imageUrl: tender.images[0]?.url ?? null,
              city: tender.city ?? tender.locality?.name ?? null,
              budgetMin:
                tender.budgetMin != null ? Number(tender.budgetMin) : null,
              budgetMax:
                tender.budgetMax != null ? Number(tender.budgetMax) : null,
              endsAt: tender.endsAt,
              categoryName: tender.category,
              datePublished: tender.createdAt,
            }),
            breadcrumbList([
              { name: "Գլխավոր", path: ROUTES.home },
              { name: "Մրցույթներ", path: ROUTES.tenders },
              {
                name: tender.title,
                path: ROUTES.tenderDetail(tender.id),
              },
            ]),
          ]}
        />
      ) : null}
      <SiteHeader />

      <main className="pb-12">
        <div className="site-container">
          {tender.status === "ACTIVE" ? (
            <SeoBreadcrumbs
              className="mb-4"
              items={[
                { name: "Գլխավոր", path: ROUTES.home },
                { name: "Մրցույթներ", path: ROUTES.tenders },
                {
                  name: tender.title,
                  path: ROUTES.tenderDetail(tender.id),
                },
              ]}
            />
          ) : null}
          <div className="mb-6 flex items-center justify-between gap-3">
            <Link
              href={isOwner ? ROUTES.myTenders : ROUTES.tenders}
              className="inline-flex items-center gap-2 text-sm font-black text-slate-600 transition hover:text-slate-950"
            >
              <ArrowLeft className="size-4" />
              {isOwner ? "Իմ մրցույթներ" : "Բոլոր մրցույթները"}
            </Link>
            <TenderEndsCountdown
              endsAtIso={tender.endsAt?.toISOString() ?? null}
              initialRemainingMs={initialCountdownRemainingMs}
              performerSelected={Boolean(
                tender.awardedBidId ||
                  tender.status === "AWARDED" ||
                  tender.status === "COMPLETED",
              )}
            />
          </div>

            <article className="min-w-0 overflow-hidden rounded-4xl bg-white shadow-sm ring-1 ring-slate-200">
              <div className="border-b border-slate-100 p-6 sm:p-8">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-black ${TENDER_STATUS_BADGE[tender.status]}`}
                    >
                      {TENDER_STATUS_LABEL[tender.status]}
                    </span>
                    {isOwner ? (
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-black text-amber-900 ring-1 ring-amber-200">
                        Ձեր հայտարարություն
                      </span>
                    ) : null}
                    {canEditTender ? (
                      <Link
                        href={ROUTES.editTender(tender.id)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 px-3 py-1.5 text-xs font-black text-white shadow-sm ring-1 ring-slate-800 transition hover:bg-slate-800"
                      >
                        <Pencil className="size-3.5 shrink-0" aria-hidden />
                        Խմբագրել
                      </Link>
                    ) : null}
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700 ring-1 ring-slate-200">
                      {auctionPhase === "upcoming"
                        ? "Սպասում է մեկնարկին"
                        : auctionPhase === "live"
                          ? "Մրցույթն ընթացքի մեջ է"
                          : auctionPhase === "ended"
                            ? "Մրցույթն ավարտված է"
                            : "Մրցույթ"}
                    </span>
                    {pendingContract && (isOwner || isProposedProvider) ? (
                      <Link
                        href={
                          pendingContract.conversationId
                            ? ROUTES.messageThread(
                                pendingContract.conversationId,
                              )
                            : ROUTES.contract(pendingContract.id)
                        }
                        className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-950 ring-1 ring-amber-300 transition hover:bg-amber-200"
                      >
                        Պայմանագիր ընթացքում
                      </Link>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {cannotApplyAgain && !isOwner ? (
                      <Link
                        href={
                          isAuthenticated
                            ? ROUTES.tenderAuction(tender.id)
                            : loginHref
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700"
                      >
                        <Check className="size-4" />
                        {auctionPhase === "live"
                          ? "Մրցույթի սենյակ"
                          : auctionPhase === "upcoming"
                            ? "Սպասման սենյակ"
                            : "Իմ մասնակցությունը"}
                      </Link>
                    ) : showParticipateCta ? (
                      <Link
                        href={
                          isAuthenticated
                            ? ROUTES.tenderApply(tender.id)
                            : loginHref
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-amber-600 px-5 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-amber-700"
                      >
                        <Send className="size-4" />
                        Հերթագրվել
                        <span className="hidden text-amber-100 sm:inline">
                          ·{" "}
                          {resolvedFreeRemaining > 0
                            ? "անվճար"
                            : formatAmd(bidFee)}
                        </span>
                      </Link>
                    ) : null}
                    {isOwner ? (
                      <Link
                        href={ROUTES.tenderApplicants(tender.id)}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-slate-800"
                      >
                        <Users className="size-4 shrink-0" />
                        Դիմողներ
                        {tender._count.bids > 0 ? (
                          <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs tabular-nums">
                            {tender._count.bids}
                          </span>
                        ) : null}
                      </Link>
                    ) : null}
                    <TenderLikeButton
                      tenderId={tender.id}
                      initialLiked={initialLiked}
                      isAuthenticated={isAuthenticated}
                      loginHref={loginHref}
                    />
                  </div>
                </div>
                <h1 className="mt-4 text-2xl font-black leading-tight tracking-tight sm:text-3xl">
                  {tender.title}
                </h1>

                {viewerEligibleForPatronContact &&
                hasExistingBid &&
                contactSharedWithMe &&
                patronPhoneForViewer ? (
                  <div className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-left ring-1 ring-emerald-200">
                    <p className="text-[10px] font-black uppercase tracking-[0.14em] text-emerald-900">
                      Պատվիրատուն բացել է իր համարը ձեր համար
                    </p>
                    <a
                      href={`tel:${patronPhoneForViewer.replace(/\s/g, "")}`}
                      className="mt-2 inline-flex items-center gap-2 text-base font-black text-emerald-950 hover:underline"
                    >
                      <Phone className="size-5 shrink-0 text-emerald-700" />
                      {patronPhoneForViewer}
                    </a>
                  </div>
                ) : null}

                {bidFeeRefundInfo ? (
                  <div className="mt-5 rounded-2xl bg-amber-50 px-4 py-3 text-left ring-1 ring-amber-200">
                    <p className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-900">
                      Մուտքի վճարը վերադարձված է կրեդիտով
                    </p>
                    <p className="mt-1 text-base font-black text-amber-950">
                      {formatAmd(bidFeeRefundInfo.amount)}
                    </p>
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  {servicesToShow.map((row) => (
                    <span
                      key={row.id}
                      className="rounded-full bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 ring-1 ring-slate-200"
                    >
                      {row.category} · {row.service}
                    </span>
                  ))}
                </div>
                <div className="mt-4">
                  <TenderLiveStats
                    tenderId={tender.id}
                    initialBidCount={Number(tender._count.bids)}
                    isActive={tender.status === "ACTIVE"}
                    endsAtIso={tender.endsAt?.toISOString() ?? null}
                  />
                </div>
                {isOwner && ownerWatch && tender.status === "ACTIVE" ? (
                  <TenderOwnerAuctionBoard
                    tenderId={tender.id}
                    initial={ownerWatch}
                  />
                ) : null}
                <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold text-slate-600">
                  {placeLabel ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4 shrink-0 text-amber-700" />
                      {placeLabel}
                      {tender.address ? `, ${tender.address}` : null}
                    </span>
                  ) : tender.address ? (
                    <span>{tender.address}</span>
                  ) : null}
                  {tender.startsAt ? (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock className="size-4 shrink-0 text-slate-400" />
                      Մեկնարկ՝ {formatDateTime(tender.startsAt)}
                    </span>
                  ) : null}
                  {lowestPrice != null ? (
                    <span className="inline-flex items-center gap-1.5 font-black text-amber-800">
                      Ընթացիկ նվազագույն՝ {formatAmd(lowestPrice)}
                    </span>
                  ) : auctionPhase === "upcoming" ? (
                    <span className="inline-flex items-center gap-1.5">
                      Նվազագույն գինը կբացվի մեկնարկին
                    </span>
                  ) : null}
                  {tender.endsAt ? (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock className="size-4 shrink-0 text-slate-400" />
                      Վերջնաժամկետ՝ {formatDateTime(tender.endsAt)}
                    </span>
                  ) : null}
                </div>

                {tender.awardedBid ? (
                  <div className="mt-6 flex flex-wrap items-center gap-4 rounded-3xl bg-linear-to-br from-indigo-50 to-white px-5 py-4 ring-2 ring-indigo-200/80">
                    <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-indigo-100 ring-2 ring-white shadow-sm">
                      {tender.awardedBid.provider.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={tender.awardedBid.provider.image}
                          alt=""
                          className="size-full object-cover"
                        />
                      ) : (
                        <span className="flex size-full items-center justify-center text-xl font-black text-indigo-800">
                          {(
                            winnerDisplayName.replace(/\s+/g, " ").charAt(0) ||
                            "?"
                          ).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-indigo-700 mr-2">
                        <Trophy className="size-3.5 text-indigo-600" />
                        Վերջնական կատարող ընտրված է
                      </p>
                      <Link
                        href={ROUTES.userProfile(tender.awardedBid.provider.id)}
                        className="mt-1 inline-block text-lg font-black leading-tight text-slate-900 hover:underline"
                      >
                        {winnerDisplayName}
                      </Link>
                      <p className="mt-1 text-sm font-bold text-slate-600">
                        Առաջարկված գին՝{" "}
                        {formatAmd(Number(tender.awardedBid.price))}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              {tender.images.length > 0 ? (
                <TenderDetailImageGallery
                  fallbackAlt={tender.title}
                  images={tender.images.map((img) => ({
                    id: img.id,
                    url: img.url,
                    alt: img.alt,
                  }))}
                />
              ) : null}

              <div className="space-y-6 p-6 sm:p-8">
                <section>
                  <h2 className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">
                    Նկարագրություն
                  </h2>
                  <p className="mt-3 whitespace-pre-wrap text-sm font-semibold leading-7 text-slate-700">
                    {tender.description}
                  </p>
                </section>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
                      Բյուջեի միջակայք
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-900">
                      {budgetText}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
                      Հերթագրված մասնակիցներ
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-900">
                      {tender._count.bids}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200 sm:col-span-2">
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
                      Հրապարակում
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-800">
                      Ստեղծվել է {formatDateTime(tender.createdAt)}
                      {tender.updatedAt.getTime() !== tender.createdAt.getTime()
                        ? ` · Թարմացվել է ${formatDateTime(tender.updatedAt)}`
                        : null}
                    </p>
                  </div>
                </div>

                {!isOwner &&
                tender.status === "ACTIVE" &&
                tender.isBlindBidding ? (
                  <p className="rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-slate-200">
                    Մրցույթի ընթացքում երևում է միայն ընթացիկ նվազագույն գինը։
                    Մյուս մասնակիցների նամակներն ու ֆայլերը բացվում են ավարտից
                    հետո՝ պատվիրատուի համար։
                  </p>
                ) : null}

                {tender.documents.length > 0 ? (
                  <section>
                    <h2 className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">
                      Փաստաթղթեր
                    </h2>
                    <ul className="mt-3 space-y-2">
                      {tender.documents.map((doc) => (
                        <li key={doc.id}>
                          <a
                            href={doc.url}
                            download={doc.originalFileName}
                            className="flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 ring-1 ring-slate-200 transition hover:bg-white"
                          >
                            <FileDown className="size-4 shrink-0 text-amber-700" />
                            <span className="min-w-0 truncate">
                              {doc.originalFileName}
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {showParticipateCta ? (
                  <TenderComplaintModal
                    tenderId={tender.id}
                    tenderTitle={tender.title}
                    isAuthenticated={isAuthenticated}
                    loginHref={loginHref}
                  />
                ) : null}

                <TenderAwardLifecyclePanel
                  tenderId={tender.id}
                  status={tender.status}
                  isOwner={isOwner}
                  isWinner={isWinner}
                  clientId={tender.clientId}
                  winnerProviderId={awardedProviderId}
                  clientDisplayName={
                    revealPatronIdentity ? clientDisplayName : "Պատվիրատու"
                  }
                  revealPatronIdentity={revealPatronIdentity}
                  winnerDisplayName={winnerDisplayName}
                  viewerId={providerId ?? null}
                  providerReadyAt={tender.providerReadyAt?.toISOString() ?? null}
                  canForceComplete={Boolean(
                    tender.awardedAt &&
                      tender.awardedBid &&
                      Date.now() >=
                        tender.awardedAt.getTime() +
                          (tender.awardedBid.timelineDays ?? 0) *
                            24 *
                            60 *
                            60 *
                            1000 &&
                      (tender.awardedBid.timelineDays ?? 0) > 0,
                  )}
                  reviews={tenderReviews}
                />

                {tender.status === "ACTIVE" ? (
                  <div className="border-t border-slate-100 pt-8">
                    <TenderApplicantTeasers
                      bids={applicantPreviewBids}
                      totalBidCount={visibleApplicantCount}
                      isBlindBidding={tender.isBlindBidding}
                    />
                  </div>
                ) : null}
              </div>
            </article>
        </div>
      </main>
    </div>
  );
}
