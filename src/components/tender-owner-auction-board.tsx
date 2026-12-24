"use client";

import { ChevronRight, Timer, TrendingDown, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatAmd, formatDateTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import type {
  AuctionLowestOffer,
  AuctionPriceEventItem,
} from "@/lib/auction";

type WatchState = {
  phase: "upcoming" | "live" | "ended" | "unscheduled";
  participantCount: number;
  lowestPrice: number | null;
  lowestOffer: AuctionLowestOffer | null;
  recentEvents: AuctionPriceEventItem[];
  awaitsChoice: boolean;
};

type Props = {
  tenderId: string;
  initial: WatchState;
};

export function TenderOwnerAuctionBoard({ tenderId, initial }: Props) {
  const [state, setState] = useState(initial);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/tenders/${tenderId}/owner-watch`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = (await res.json()) as WatchState;
    setState(data);
  }, [tenderId]);

  useEffect(() => {
    const id = window.setInterval(() => {
      void refresh();
    }, 4000);
    return () => window.clearInterval(id);
  }, [refresh]);

  const phaseLabel =
    state.phase === "upcoming"
      ? "Սպասում է մեկնարկին"
      : state.phase === "live"
        ? "Մրցույթն ընթացքի մեջ է"
        : state.phase === "ended"
          ? "Մրցույթն ավարտվել է"
          : "Մրցույթ";

  return (
    <section className="mt-6 rounded-3xl bg-slate-50 p-4 ring-1 ring-slate-200 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-700">
            Ձեր մրցույթի ընթացքը
          </p>
          <h2 className="mt-1 text-lg font-black text-slate-950">{phaseLabel}</h2>
        </div>
        <Link
          href={ROUTES.tenderApplicants(tenderId)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-black text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          {state.awaitsChoice ? "Ընտրել կատարողին" : "Դիտել մասնակիցներին"}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200">
          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
            Մասնակիցներ
          </p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-black text-slate-950">
            <Users className="size-5 text-amber-700" aria-hidden />
            {state.participantCount}
          </p>
        </div>
        <div className="rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-800">
            Ընթացիկ նվազագույն
          </p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-black text-amber-950">
            <TrendingDown className="size-5 text-amber-700" aria-hidden />
            {state.lowestPrice != null
              ? formatAmd(state.lowestPrice)
              : state.phase === "upcoming"
                ? "Կբացվի մեկնարկին"
                : "Դեռ չկա"}
          </p>
        </div>
      </div>

      {state.awaitsChoice && state.lowestOffer ? (
        <div className="mt-4 rounded-2xl bg-white px-4 py-4 ring-1 ring-amber-200">
          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-800">
            Ամենացածր առաջարկ
          </p>
          <p className="mt-1 text-base font-black text-slate-950">
            <Link
              href={ROUTES.userProfile(state.lowestOffer.provider.id)}
              className="transition hover:text-amber-900 focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              {state.lowestOffer.provider.name}
            </Link>
            <span className="font-black text-amber-900">
              {" "}
              · {formatAmd(state.lowestOffer.price)}
            </span>
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-600">
            Սա ավտոմատ հաղթող չէ։ Համեմատեք առաջարկները և ընտրեք կատարողին։
            {state.lowestOffer.timelineDays
              ? ` Կատարման ժամկետ՝ ${state.lowestOffer.timelineDays} օր։`
              : ""}
          </p>
        </div>
      ) : null}

      <div className="mt-4">
        <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
          Վերջին 3 գնային առաջարկ
        </p>
        {state.recentEvents.length === 0 ? (
          <p className="mt-2 text-sm font-semibold text-slate-600">
            Դեռ գնային առաջարկ չկա։
          </p>
        ) : (
          <ol className="mt-2 space-y-2">
            {state.recentEvents.map((event, index) => (
              <li
                key={event.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200"
              >
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-950">
                    {index === 0 ? "Վերջինը՝ " : ""}
                    <Link
                      href={ROUTES.userProfile(event.provider.id)}
                      className="transition hover:text-amber-900 focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      {event.provider.name}
                    </Link>
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Timer className="size-3.5 shrink-0" aria-hidden />
                    {formatDateTime(event.createdAt)}
                  </p>
                </div>
                <p className="text-sm font-black text-slate-900">
                  {formatAmd(event.price)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
