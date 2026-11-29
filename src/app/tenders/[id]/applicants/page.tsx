import { ArrowLeft, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import {
  TenderApplicantsClient,
  type ApplicantBidItem,
} from "@/components/tender-applicants-client";
import { authOptions } from "@/lib/auth";
import { formatAmd } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import { TENDER_STATUS_BADGE, TENDER_STATUS_LABEL } from "@/lib/tender-status";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const tender = await prisma.tender.findUnique({
    where: { id },
    select: { title: true },
  });
  return {
    title: tender ? `Դիմողներ — ${tender.title}` : "Մրցույթի դիմողներ",
    robots: { index: false, follow: false },
  };
}

export default async function TenderApplicantsPage({ params }: Props) {
  const { id: tenderId } = await params;
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect(
      `${ROUTES.login}?callbackUrl=${encodeURIComponent(
        ROUTES.tenderApplicants(tenderId),
      )}`,
    );
  }

  const tender = await prisma.tender.findUnique({
    where: { id: tenderId },
    select: {
      id: true,
      clientId: true,
      title: true,
      category: true,
      service: true,
      status: true,
      awardedBidId: true,
      budgetMin: true,
      budgetMax: true,
      contracts: {
        where: { status: { in: ["PENDING_CLIENT", "PENDING_PROVIDER"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, bidId: true },
      },
      bids: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          price: true,
          timelineDays: true,
          coverLetter: true,
          bidFeeAmount: true,
          ownerContactSharedAt: true,
          createdAt: true,
          attachments: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              kind: true,
              url: true,
              originalFileName: true,
              mimeType: true,
            },
          },
          provider: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              image: true,
              bio: true,
              telegramVerifiedAt: true,
              isVerified: true,
              accountType: true,
              companyName: true,
              reviewsReceived: {
                where: { moderationStatus: "APPROVED" },
                orderBy: { createdAt: "desc" },
                select: {
                  id: true,
                  rating: true,
                  comment: true,
                  isPlatformPenalty: true,
                  createdAt: true,
                  reviewer: { select: { name: true, companyName: true } },
                  tender: { select: { title: true } },
                },
              },
              _count: {
                select: {
                  portfolioItems: true,
                  credentials: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!tender) {
    notFound();
  }

  if (tender.clientId !== session.user.id) {
    redirect(ROUTES.tenderDetail(tenderId));
  }

  const providerIds = Array.from(
    new Set(tender.bids.map((b) => b.provider.id)),
  );

  const completedCountsRaw =
    providerIds.length > 0
      ? await prisma.bid.groupBy({
          by: ["providerId"],
          where: {
            providerId: { in: providerIds },
            status: "ACCEPTED",
            tender: { status: "COMPLETED" },
          },
          _count: { id: true },
        })
      : [];

  const completedCountByProvider = new Map(
    completedCountsRaw.map((row) => [row.providerId, row._count.id]),
  );

  const pendingContract = tender.contracts[0] ?? null;

  const serializedBids: ApplicantBidItem[] = tender.bids.map((b) => {
    const approvedReviews = b.provider.reviewsReceived;
    const reviewCount = approvedReviews.length;
    const avgRating =
      reviewCount > 0
        ? approvedReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount
        : null;

    return {
      id: b.id,
      status: b.status,
      price: Number(b.price),
      timelineDays: b.timelineDays,
      coverLetter: b.coverLetter,
      bidFeeAmount: Number(b.bidFeeAmount),
      ownerContactSharedAt: b.ownerContactSharedAt?.toISOString() ?? null,
      createdAt: b.createdAt.toISOString(),
      attachments: b.attachments,
      provider: {
        id: b.provider.id,
        name: b.provider.name,
        email: b.provider.email,
        phone: b.provider.phone,
        image: b.provider.image,
        bio: b.provider.bio,
        telegramVerifiedAt: b.provider.telegramVerifiedAt?.toISOString() ?? null,
        isVerified: b.provider.isVerified,
        accountType: b.provider.accountType,
        companyName: b.provider.companyName,
        avgRating,
        reviewCount,
        completedJobsCount: completedCountByProvider.get(b.provider.id) ?? 0,
        portfolioCount: b.provider._count.portfolioItems,
        credentialsCount: b.provider._count.credentials,
        recentReviews: approvedReviews.slice(0, 5).map((r) => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          isPlatformPenalty: r.isPlatformPenalty,
          createdAt: r.createdAt.toISOString(),
          reviewerName:
            r.reviewer.companyName?.trim() ||
            r.reviewer.name?.trim() ||
            "Պատվիրատու",
          tenderTitle: r.tender.title,
        })),
      },
    };
  });

  const minPrice =
    serializedBids.length > 0
      ? Math.min(...serializedBids.map((b) => b.price))
      : null;
  const maxPrice =
    serializedBids.length > 0
      ? Math.max(...serializedBids.map((b) => b.price))
      : null;

  return (
    <div className="min-h-screen bg-[#f7f4ee] text-slate-950">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-4 sm:px-6 lg:px-8">
        <div className="mb-5">
          <Link
            href={ROUTES.tenderDetail(tender.id)}
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-black text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:text-slate-950"
          >
            <ArrowLeft className="size-4" />
            Վերադառնալ մրցույթին
          </Link>
        </div>

        <header className="mb-6 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 px-3 py-1 text-[11px] font-black text-white">
              <Users className="size-3.5" />
              Դիմողներ · {serializedBids.length}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-[11px] font-black ${TENDER_STATUS_BADGE[tender.status]}`}
            >
              {TENDER_STATUS_LABEL[tender.status]}
            </span>
            <span className="text-xs font-bold text-slate-500">
              {tender.category} · {tender.service}
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
            {tender.title}
          </h1>

          {minPrice !== null && maxPrice !== null ? (
            <p className="mt-2 text-sm font-semibold text-slate-600">
              Առաջարկների գների միջակայք՝{" "}
              <span className="font-black text-slate-900">
                {minPrice === maxPrice
                  ? formatAmd(minPrice)
                  : `${formatAmd(minPrice)} – ${formatAmd(maxPrice)}`}
              </span>
            </p>
          ) : null}
        </header>

        <TenderApplicantsClient
          tenderId={tender.id}
          tenderStatus={tender.status}
          awardedBidId={tender.awardedBidId}
          hasPendingContract={Boolean(pendingContract)}
          pendingContractBidId={pendingContract?.bidId ?? null}
          bids={serializedBids}
        />
      </main>
    </div>
  );
}
