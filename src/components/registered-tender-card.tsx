"use client";

import {
  CalendarClock,
  ChevronRight,
  Clock3,
  MapPin,
  Timer,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { TenderLikeButton } from "@/components/tender-like-button";
import { TenderThumb } from "@/components/tender-thumb";
import { getAuctionPhase, type AuctionPhase } from "@/lib/auction-schedule";
import { formatAmd, formatDateTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { BID_STATUS_BADGE, BID_STATUS_LABEL } from "@/lib/tender-status";
import type { BidStatus } from "@/generated/prisma/client";

const PHASE_LABEL: Record<AuctionPhase, string> = {
  upcoming: "Սպասում է մեկնարկին",
  live: "Ընթանում է",
  ended: "Ավարտվել է",
  unscheduled: "Ժամանակացույց չկա",
};

const PHASE_BADGE: Record<AuctionPhase, string> = {
  upcoming: "bg-amber-50 text-amber-900 ring-amber-200",
  live: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  ended: "bg-slate-100 text-slate-700 ring-slate-200",
  unscheduled: "bg-slate-100 text-slate-600 ring-slate-200",
};

function roomCta(phase: AuctionPhase): string {
  if (phase === "live") return "Մտնել մրցույթի սենյակ";
  if (phase === "upcoming") return "Բացել սպասման սենյակը";
  return "Դիտել մրցույթի արդյունքը";
}

type Props = {
  tenderId: string;
  title: string;
  category: string;
  service: string;
  city: string | null;
  startsAt: string | null;
  endsAt: string | null;
  imageUrl: string | null;
  price: number;
  timelineDays: number | null;
  bidStatus: BidStatus;
  initialLiked: boolean;
};

export function RegisteredTenderCard({
  tenderId,
  title,
  category,
  service,
  city,
  startsAt,
  endsAt,
  imageUrl,
  price,
  timelineDays,
  bidStatus,
  initialLiked,
}: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const phase = getAuctionPhase({
    startsAt: startsAt ? new Date(startsAt) : null,
    endsAt: endsAt ? new Date(endsAt) : null,
    now: new Date(now),
  });
  const auctionHref = ROUTES.tenderAuction(tenderId);
  const cta = roomCta(phase);

  return (
    <article className="group relative overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-xl hover:ring-slate-300">
      <div className="absolute right-4 top-4 z-10">
        <TenderLikeButton
          tenderId={tenderId}
          initialLiked={initialLiked}
          isAuthenticated
          loginHref={ROUTES.login}
          size="sm"
          tenderTitle={title}
        />
      </div>

      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-stretch sm:gap-6 sm:p-6">
        <div className="relative shrink-0 overflow-hidden rounded-2xl bg-linear-to-br from-slate-100 to-slate-200 ring-1 ring-slate-200 sm:w-44 sm:self-start md:w-48">
          <TenderThumb
            src={imageUrl}
            alt=""
            className="aspect-4/3 w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col pr-12">
          <header className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ring-1 ${PHASE_BADGE[phase]}`}
            >
              {PHASE_LABEL[phase]}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${BID_STATUS_BADGE[bidStatus]}`}
            >
              {BID_STATUS_LABEL[bidStatus]}
            </span>
            <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-black text-amber-800 ring-1 ring-amber-200">
              {category}
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              · {service}
            </span>
          </header>

          <h2 className="mt-3 line-clamp-2 text-lg font-black leading-tight text-slate-950 sm:text-xl">
            <Link
              href={auctionHref}
              className="transition hover:text-amber-900 focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              {title}
            </Link>
          </h2>

          <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-500">
            {city ? (
              <div className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0 text-amber-700" aria-hidden />
                <dt className="sr-only">Քաղաք</dt>
                <dd>{city}</dd>
              </div>
            ) : null}
            <div className="inline-flex items-center gap-1.5">
              <Timer className="size-3.5 shrink-0 text-slate-400" aria-hidden />
              <dt className="sr-only">Մեկնարկ</dt>
              <dd>Մեկնարկ՝ {startsAt ? formatDateTime(startsAt) : "նշված չէ"}</dd>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Clock3 className="size-3.5 shrink-0 text-slate-400" aria-hidden />
              <dt className="sr-only">Ավարտ</dt>
              <dd>Ավարտ՝ {endsAt ? formatDateTime(endsAt) : "նշված չէ"}</dd>
            </div>
          </dl>
        </div>
      </div>

      <footer className="grid grid-cols-1 items-stretch gap-3 border-t border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:gap-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-amber-700 ring-1 ring-slate-200">
            <Wallet className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">
              Ձեր գինը
            </p>
            <p className="truncate text-sm font-black text-slate-900">
              {formatAmd(price)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-amber-700 ring-1 ring-slate-200">
            <CalendarClock className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">
              Կատարման ժամկետ
            </p>
            <p className="text-sm font-black text-slate-900">
              {timelineDays ? `${timelineDays} օր` : "Նշված չէ"}
            </p>
          </div>
        </div>

        <Link
          href={auctionHref}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-center rounded-full bg-slate-950 px-5 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-amber-500 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 sm:px-6 sm:py-3 sm:text-sm"
        >
          {cta}
          <span className="sr-only">՝ {title}</span>
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </footer>
    </article>
  );
}
