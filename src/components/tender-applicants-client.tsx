"use client";

import {
  Award,
  BadgeCheck,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  FolderKanban,
  Loader2,
  Mail,
  MessageSquareText,
  Phone,
  Star,
  Trophy,
  UserCircle2,
  UserMinus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AccountTypeBadge } from "@/components/account-type-badge";
import type { BidStatus, TenderStatus } from "@/generated/prisma/client";
import type { AccountTypeValue } from "@/lib/account-type";
import { formatAmd, formatDateTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { BID_STATUS_BADGE, BID_STATUS_LABEL } from "@/lib/tender-status";
import { toastError, toastSuccess } from "@/lib/toast";

export type ApplicantReviewItem = {
  id: string;
  rating: number;
  comment: string | null;
  isPlatformPenalty: boolean;
  createdAt: string;
  reviewerName: string;
  tenderTitle: string;
};

export type ApplicantBidItem = {
  id: string;
  status: BidStatus;
  price: number;
  timelineDays: number | null;
  coverLetter: string;
  bidFeeAmount: number;
  ownerContactSharedAt: string | null;
  createdAt: string;
  attachments: Array<{
    id: string;
    kind: string;
    url: string;
    originalFileName: string;
    mimeType: string | null;
  }>;
  provider: {
    id: string;
    name: string | null;
    email: string;
    phone: string | null;
    image: string | null;
    bio: string | null;
    telegramVerifiedAt: string | null;
    isVerified: boolean;
    accountType: AccountTypeValue;
    companyName: string | null;
    avgRating: number | null;
    reviewCount: number;
    completedJobsCount: number;
    portfolioCount: number;
    credentialsCount: number;
    recentReviews: ApplicantReviewItem[];
  };
};

type Props = {
  tenderId: string;
  tenderStatus: TenderStatus;
  awardedBidId: string | null;
  hasPendingContract: boolean;
  pendingContractBidId: string | null;
  bids: ApplicantBidItem[];
  lowestBidId?: string | null;
  defaultSort?: SortKey;
};

type SortKey = "newest" | "price_asc" | "price_desc" | "rating_desc";

function StarRow({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`size-3.5 ${
            n <= Math.round(rating)
              ? "fill-amber-400 text-amber-400"
              : "text-slate-300"
          }`}
        />
      ))}
    </span>
  );
}

export function TenderApplicantsClient({
  tenderId,
  tenderStatus,
  awardedBidId,
  hasPendingContract,
  pendingContractBidId,
  bids,
  lowestBidId = null,
  defaultSort = "newest",
}: Props) {
  const router = useRouter();
  const [sortBy, setSortBy] = useState<SortKey>(defaultSort);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [expandedReviews, setExpandedReviews] = useState<Record<string, boolean>>({});
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [awardConfirmForId, setAwardConfirmForId] = useState<string | null>(null);
  const [awardingId, setAwardingId] = useState<string | null>(null);
  const [removeConfirmForId, setRemoveConfirmForId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const canSelectPerformer =
    tenderStatus === "ACTIVE" && !awardedBidId && !hasPendingContract;
  const canRemoveAwarded =
    tenderStatus === "AWARDED" && Boolean(awardedBidId);

  const filteredAndSorted = useMemo(() => {
    const list =
      statusFilter === "ALL"
        ? [...bids]
        : bids.filter((b) => b.status === statusFilter);

    list.sort((a, b) => {
      // Keep winning or pending-contract bid on top for clarity
      const aPinned =
        a.id === awardedBidId || a.id === pendingContractBidId ? 1 : 0;
      const bPinned =
        b.id === awardedBidId || b.id === pendingContractBidId ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;

      if (sortBy === "price_asc") return a.price - b.price;
      if (sortBy === "price_desc") return b.price - a.price;
      if (sortBy === "rating_desc") {
        const ra = a.provider.avgRating ?? -1;
        const rb = b.provider.avgRating ?? -1;
        if (rb !== ra) return rb - ra;
        return b.provider.reviewCount - a.provider.reviewCount;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return list;
  }, [bids, statusFilter, sortBy, awardedBidId, pendingContractBidId]);

  const removePerformer = async (bidId: string) => {
    setRemovingId(bidId);
    const isPendingProposal =
      pendingContractBidId !== null && bidId === pendingContractBidId;
    try {
      const res = await fetch(
        isPendingProposal
          ? `/api/tenders/${tenderId}/contract/cancel`
          : `/api/tenders/${tenderId}/unaward`,
        { method: "POST" },
      );
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        if (data?.error === "NOT_AWARDED") {
          toastError(
            "Չի հաջողվել",
            "Կատարողը այլևս ընտրված չէ։ Թարմացրեք էջը։",
          );
        } else {
          toastError("Սխալ", "Չհաջողվեց հանել կատարողին։");
        }
        return;
      }

      setRemoveConfirmForId(null);
      toastSuccess(
        "Հանված է",
        isPendingProposal
          ? "Պայմանագրի առաջարկը չեղարկված է։ Կարող եք այլ կատարող ընտրել։"
          : "Կատարողի ընտրությունը հանված է։ Մրցույթը նորից ակտիվ է։",
      );
      router.refresh();
    } catch {
      toastError("Ցանցի խնդիր", "Փորձեք նորից։");
    } finally {
      setRemovingId(null);
    }
  };

  const awardBid = async (bidId: string) => {
    setAwardingId(bidId);
    try {
      const res = await fetch(`/api/tenders/${tenderId}/award`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bidId }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        conversationId?: string | null;
      } | null;

      if (!res.ok) {
        const msgMap: Record<string, string> = {
          TENDER_NOT_ACTIVE: "Մրցույթը այլևս ակտիվ չէ։",
          ALREADY_AWARDED: "Կատարող արդեն ընտրված է։",
          CONTRACT_ALREADY_PENDING:
            "Արդեն կա սպասվող պայմանագրի առաջարկ։ Նախ ավարտեք կամ չեղարկեք այն։",
          BID_NOT_ELIGIBLE:
            "Կարող եք ընտրել միայն մոդերացիայից անցած առաջարկը։",
        };
        toastError(
          "Չհաջողվեց",
          (data?.error && msgMap[data.error]) || "Չհաջողվեց սկսել պայմանագիրը։",
        );
        return;
      }

      setAwardConfirmForId(null);
      toastSuccess(
        "Կատարողն ընտրված է",
        "Ձեր ընտրությունը համարվում է համաձայնություն։ Կատարողը 48 ժամում պետք է ընդունի աշխատանքը զրույցում։",
      );
      if (data?.conversationId) {
        router.push(ROUTES.messageThread(data.conversationId));
      } else {
        router.refresh();
      }
    } catch {
      toastError("Ցանցի խնդիր", "Փորձեք նորից։");
    } finally {
      setAwardingId(null);
    }
  };

  const shareContact = async (bidId: string) => {
    setSharingId(bidId);
    try {
      const res = await fetch(
        `/api/tenders/${tenderId}/bids/${bidId}/share-contact`,
        { method: "PATCH" },
      );
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        if (data?.error === "OWNER_PHONE_MISSING") {
          toastError(
            "Հեռախոս չկա",
            "Ձեր պրոֆիլում հեռախոսահամար չկա։ Ավելացրեք այն «Իմ հաշիվ» էջում։",
          );
        } else {
          toastError("Սխալ", "Չհաջողվեց բացել կապը։");
        }
        return;
      }

      toastSuccess(
        "Կապը բացված է",
        "Դիմողը կկարողանա տեսնել ձեր հեռախոսահամարը։",
      );
      router.refresh();
    } catch {
      toastError("Ցանցի խնդիր", "Փորձեք նորից։");
    } finally {
      setSharingId(null);
    }
  };

  if (bids.length === 0) {
    return (
      <div className="rounded-3xl bg-white p-10 text-center shadow-sm ring-1 ring-slate-200">
        <p className="text-base font-black text-slate-900">
          Դեռ դիմողներ չկան
        </p>
        <p className="mt-2 text-sm font-semibold text-slate-500">
          Երբ մասնագետները դիմեն ձեր մրցույթին, բոլոր առաջարկները կհայտնվեն այստեղ։
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Filter & Sort bar */}
      <div className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            { value: "ALL", label: `Բոլորը (${bids.length})` },
            {
              value: "SHORTLISTED",
              label: `Հաստատված (${bids.filter((b) => b.status === "SHORTLISTED").length})`,
            },
            {
              value: "ACCEPTED",
              label: `Ընտրված (${bids.filter((b) => b.status === "ACCEPTED").length})`,
            },
            {
              value: "PENDING",
              label: `Սպասում (${bids.filter((b) => b.status === "PENDING").length})`,
            },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-black transition ${
                statusFilter === tab.value
                  ? "bg-slate-950 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
          <span>Դասավորել՝</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-black text-slate-900 outline-none"
          >
            <option value="newest">Նորերը առաջինը</option>
            <option value="price_asc">Գինը՝ ցածրից բարձր</option>
            <option value="price_desc">Գինը՝ բարձրից ցածր</option>
            <option value="rating_desc">Վարկանիշը՝ բարձրից</option>
          </select>
        </label>
      </div>

      {filteredAndSorted.length === 0 ? (
        <div className="rounded-3xl bg-white p-8 text-center text-sm font-semibold text-slate-500 ring-1 ring-slate-200">
          Այս ֆիլտրով դիմողներ չկան։
        </div>
      ) : (
        <ul className="space-y-5">
          {filteredAndSorted.map((bid) => {
            const p = bid.provider;
            const displayName =
              p.accountType === "LEGAL_ENTITY" && p.companyName?.trim()
                ? p.companyName.trim()
                : p.name?.trim() || "Անուն չկա";
            const initial = (displayName.charAt(0) || "?").toUpperCase();
            const shared = Boolean(bid.ownerContactSharedAt);
            const canShare =
              bid.status !== "REJECTED" && bid.status !== "WITHDRAWN";
            const isWinningBid =
              awardedBidId !== null && bid.id === awardedBidId;
            const isLowestOffer = lowestBidId !== null && bid.id === lowestBidId;
            const isPendingProposal =
              pendingContractBidId !== null && bid.id === pendingContractBidId;
            const canRemoveThis =
              (canRemoveAwarded && isWinningBid) ||
              (hasPendingContract && isPendingProposal);
            const reviewsOpen = Boolean(expandedReviews[bid.id]);

            return (
              <li
                key={bid.id}
                className={`rounded-3xl bg-white p-5 shadow-sm ring-1 transition sm:p-6 ${
                  isWinningBid || isPendingProposal
                    ? "ring-2 ring-indigo-400"
                    : isLowestOffer
                      ? "ring-2 ring-amber-400"
                      : "ring-slate-200"
                }`}
              >
                {/* Top row: provider identity + price box */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-4">
                    <Link
                      href={ROUTES.userProfile(p.id)}
                      className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200"
                    >
                      {p.image ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={p.image}
                          alt={displayName}
                          className="size-full object-cover"
                        />
                      ) : (
                        <span className="flex size-full items-center justify-center text-xl font-black text-slate-600">
                          {initial}
                        </span>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isWinningBid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-white">
                            <Trophy className="size-3" />
                            Ընտրված կատարող
                          </span>
                        ) : null}
                        {isPendingProposal ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-white">
                            Պայմանագիր ընթացքում
                          </span>
                        ) : null}
                        {isLowestOffer && !isWinningBid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-950 ring-1 ring-amber-200">
                            Ամենացածր առաջարկ
                          </span>
                        ) : null}
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-black ${BID_STATUS_BADGE[bid.status]}`}
                        >
                          {bid.status === "PENDING"
                            ? "Ստուգման մեջ"
                            : BID_STATUS_LABEL[bid.status]}
                        </span>
                        <AccountTypeBadge accountType={p.accountType} />
                        {p.isVerified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-800 ring-1 ring-emerald-200">
                            <BadgeCheck className="size-3" />
                            Վերիֆիկացված
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <Link
                          href={ROUTES.userProfile(p.id)}
                          className="text-lg font-black text-slate-950 hover:text-amber-700 hover:underline"
                        >
                          {displayName}
                        </Link>
                        {p.accountType === "LEGAL_ENTITY" &&
                        p.companyName?.trim() &&
                        p.name?.trim() ? (
                          <span className="text-xs font-semibold text-slate-500">
                            Կոնտակտ՝ {p.name.trim()}
                          </span>
                        ) : null}
                      </div>
                      {bid.status === "PENDING" ? (
                        <p className="mt-2 text-xs font-bold text-amber-800">
                          Այս առաջարկը ստուգվում է։ Ընտրել հնարավոր կլինի ստուգումից հետո։
                        </p>
                      ) : null}

                      {/* Rating + stats */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-bold text-slate-600">
                        {p.avgRating !== null && p.reviewCount > 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-slate-900">
                            <StarRow rating={p.avgRating} />
                            <span className="font-black">
                              {p.avgRating.toFixed(1)}
                            </span>
                            <span className="font-semibold text-slate-500">
                              ({p.reviewCount} կարծիք)
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <Star className="size-3.5" />
                            Դեռ կարծիքներ չկան
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="size-3.5 text-slate-400" />
                          {p.completedJobsCount} ավարտված գործ
                        </span>

                        {p.portfolioCount > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <FolderKanban className="size-3.5 text-slate-400" />
                            {p.portfolioCount} պորտֆոլիո
                          </span>
                        ) : null}

                        {p.credentialsCount > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <Award className="size-3.5 text-slate-400" />
                            {p.credentialsCount} վկայական
                          </span>
                        ) : null}
                      </div>

                      {/* Contact links */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold">
                        <a
                          href={`mailto:${p.email}`}
                          className="inline-flex items-center gap-1.5 text-sky-700 hover:underline"
                        >
                          <Mail className="size-3.5 shrink-0" />
                          {p.email}
                        </a>
                        {p.phone ? (
                          <a
                            href={`tel:${p.phone.replace(/\s/g, "")}`}
                            className="inline-flex items-center gap-1.5 text-emerald-800 hover:underline"
                          >
                            <Phone className="size-3.5 shrink-0" />
                            {p.phone}
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-400">
                            <Phone className="size-3.5" />
                            Հեռախոս չկա
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Offer price & timeline box */}
                  <div className="shrink-0 rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200 sm:min-w-[180px] sm:text-right">
                    <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
                      Առաջարկվող գին
                    </p>
                    <p className="mt-1 text-xl font-black text-slate-950">
                      {formatAmd(bid.price)}
                    </p>
                    {bid.timelineDays != null ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                        <Clock className="size-3.5 text-slate-400" />
                        {bid.timelineDays} օր
                      </p>
                    ) : null}
                    <p className="mt-1 text-[11px] font-semibold text-slate-400">
                      {formatDateTime(bid.createdAt)}
                    </p>
                  </div>
                </div>

                {/* Provider Bio */}
                {p.bio?.trim() ? (
                  <div className="mt-4 rounded-2xl bg-slate-50/70 px-4 py-3 ring-1 ring-slate-100">
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                      Մասնագետի մասին
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-xs font-semibold leading-relaxed text-slate-700">
                      {p.bio.trim()}
                    </p>
                  </div>
                ) : null}

                {/* Cover letter */}
                <div className="mt-4 rounded-2xl bg-[#f7f4ee]/60 px-4 py-3.5 ring-1 ring-slate-200/70">
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
                    Ուղեկից նամակ
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm font-semibold leading-relaxed text-slate-800">
                    {bid.coverLetter}
                  </p>
                </div>

                {/* Attachments */}
                {bid.attachments.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                      Կցված ֆայլեր
                    </p>
                    <ul className="flex flex-wrap gap-2">
                      {bid.attachments.map((att) =>
                        att.kind === "IMAGE" ? (
                          <li key={att.id}>
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="block size-16 overflow-hidden rounded-xl ring-1 ring-slate-200"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={att.url}
                                alt=""
                                className="size-full object-cover"
                              />
                            </a>
                          </li>
                        ) : (
                          <li key={att.id}>
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex max-w-[14rem] items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
                            >
                              <FileText className="size-3.5 shrink-0 text-amber-700" />
                              <span className="truncate">
                                {att.originalFileName}
                              </span>
                            </a>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                ) : null}

                {/* Reviews / Feedback section */}
                {p.recentReviews.length > 0 ? (
                  <div className="mt-4 rounded-2xl bg-amber-50/50 p-4 ring-1 ring-amber-200/70">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedReviews((prev) => ({
                          ...prev,
                          [bid.id]: !prev[bid.id],
                        }))
                      }
                      className="flex w-full items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-black text-amber-950">
                        <MessageSquareText className="size-4 text-amber-700" />
                        Կարծիքներ և գնահատականներ ({p.reviewCount})
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-black text-amber-800">
                        {reviewsOpen ? "Թաքցնել" : "Դիտել"}
                        {reviewsOpen ? (
                          <ChevronUp className="size-4" />
                        ) : (
                          <ChevronDown className="size-4" />
                        )}
                      </span>
                    </button>

                    {reviewsOpen ? (
                      <div className="mt-3 space-y-3 border-t border-amber-200/60 pt-3">
                        {p.recentReviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-xl bg-white p-3 ring-1 ring-amber-100"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <StarRow rating={rev.rating} />
                                <span className="text-xs font-black text-slate-900">
                                  {rev.isPlatformPenalty
                                    ? "Tend.am հարթակ"
                                    : rev.reviewerName}
                                </span>
                              </div>
                              <span className="text-[11px] font-semibold text-slate-400">
                                {formatDateTime(rev.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] font-bold text-slate-500">
                              Մրցույթ՝ {rev.tenderTitle}
                            </p>
                            {rev.comment?.trim() ? (
                              <p className="mt-1.5 whitespace-pre-wrap text-xs font-semibold leading-relaxed text-slate-700">
                                {rev.comment.trim()}
                              </p>
                            ) : null}
                          </div>
                        ))}

                        {p.reviewCount > p.recentReviews.length ? (
                          <Link
                            href={ROUTES.userProfile(p.id)}
                            className="inline-block text-xs font-black text-amber-800 hover:underline"
                          >
                            Տեսնել բոլոր {p.reviewCount} կարծիքները պրոֆիլում →
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Action buttons */}
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  {canRemoveThis ? (
                    removeConfirmForId === bid.id ? (
                      <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
                        <p className="w-full text-xs font-bold text-slate-700 sm:flex-1">
                          {isWinningBid
                            ? "Հանե՞լ կատարողին։ Մրցույթը կդառնա ակտիվ, կարող եք այլ մեկին ընտրել։"
                            : "Չեղարկե՞լ պայմանագրի առաջարկը այս դիմողի համար։"}
                        </p>
                        <div className="flex shrink-0 gap-2">
                          <button
                            type="button"
                            disabled={removingId !== null}
                            onClick={() => void removePerformer(bid.id)}
                            className="inline-flex items-center gap-2 rounded-2xl bg-rose-700 px-4 py-2.5 text-xs font-black text-white transition hover:bg-rose-600 disabled:opacity-50"
                          >
                            {removingId === bid.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <UserMinus className="size-4" />
                            )}
                            Հանել
                          </button>
                          <button
                            type="button"
                            disabled={removingId !== null}
                            onClick={() => setRemoveConfirmForId(null)}
                            className="rounded-2xl bg-slate-200 px-4 py-2.5 text-xs font-black text-slate-800 hover:bg-slate-300 disabled:opacity-50"
                          >
                            Ոչ
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={removingId !== null}
                        onClick={() => setRemoveConfirmForId(bid.id)}
                        className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-black text-rose-800 ring-1 ring-rose-200 transition hover:bg-rose-50 disabled:opacity-50"
                      >
                        <UserMinus className="size-4" />
                        {isWinningBid
                          ? "Հանել կատարողին"
                          : "Չեղարկել առաջարկը"}
                      </button>
                    )
                  ) : null}

                  {bid.status === "SHORTLISTED" &&
                  canSelectPerformer &&
                  !isWinningBid &&
                  !isPendingProposal ? (
                    awardConfirmForId === bid.id ? (
                      <div className="flex w-full flex-col gap-3 rounded-2xl bg-emerald-50/70 p-4 ring-1 ring-emerald-200">
                        <p className="text-xs font-bold text-slate-700">
                          Ձեր ընտրությունը համարվում է համաձայնություն։ Կատարողը
                          48 ժամում պետք է ընդունի աշխատանքը։
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={awardingId !== null}
                            onClick={() => void awardBid(bid.id)}
                            className="inline-flex items-center gap-2 rounded-2xl bg-emerald-700 px-4 py-2.5 text-xs font-black text-white transition hover:bg-emerald-600 disabled:opacity-50"
                          >
                            {awardingId === bid.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <Trophy className="size-4" />
                            )}
                            Ընտրել այս կատարողին
                          </button>
                          <button
                            type="button"
                            disabled={awardingId !== null}
                            onClick={() => setAwardConfirmForId(null)}
                            className="rounded-2xl bg-slate-200 px-4 py-2.5 text-xs font-black text-slate-800 hover:bg-slate-300 disabled:opacity-50"
                          >
                            Չեղարկել
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={awardingId !== null}
                        onClick={() => setAwardConfirmForId(bid.id)}
                        className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white transition hover:bg-indigo-500 disabled:opacity-50"
                      >
                        <Trophy className="size-4" />
                        Ընտրել այս կատարողին
                      </button>
                    )
                  ) : null}

                  {canShare ? (
                    shared ? (
                      <span className="rounded-2xl bg-emerald-50 px-4 py-2 text-xs font-black text-emerald-900 ring-1 ring-emerald-200">
                        Ձեր համարը բացված է այս դիմողի համար
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={sharingId !== null}
                        onClick={() => void shareContact(bid.id)}
                        className="inline-flex items-center gap-2 rounded-2xl bg-amber-600 px-4 py-2.5 text-xs font-black text-white transition hover:bg-amber-500 disabled:opacity-50"
                      >
                        {sharingId === bid.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Phone className="size-4" />
                        )}
                        Կիսվել իմ հեռախոսահամարով
                      </button>
                    )
                  ) : null}

                  <Link
                    href={ROUTES.userProfile(p.id)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-2.5 text-xs font-black text-slate-800 transition hover:bg-slate-200"
                  >
                    <UserCircle2 className="size-4" />
                    Դիտել պրոֆիլը
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
