"use client";

import { Loader2, Timer, TrendingDown } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatAmd, formatDateTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { BID_STATUS_BADGE, BID_STATUS_LABEL } from "@/lib/tender-status";
import { toastError, toastSuccess } from "@/lib/toast";
import type { BidStatus } from "@/generated/prisma/client";

type AuctionState = {
  tenderId: string;
  title: string;
  phase: "upcoming" | "live" | "ended" | "unscheduled";
  startsAt: string | null;
  endsAt: string | null;
  durationMinutes: number | null;
  lowestPrice: number | null;
  participantCount: number;
  myBid: {
    id: string;
    price: number;
    timelineDays: number | null;
    status: string;
  } | null;
  canRegister: boolean;
  canLower: boolean;
};

type Props = {
  tenderId: string;
  initial: AuctionState;
  serverNow: number;
};

const PHASE_BADGE: Record<AuctionState["phase"], string> = {
  upcoming: "bg-amber-50 text-amber-900 ring-amber-200",
  live: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  ended: "bg-slate-100 text-slate-700 ring-slate-200",
  unscheduled: "bg-slate-100 text-slate-600 ring-slate-200",
};

function formatPrice(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 12);
  if (!digits) return "";
  return new Intl.NumberFormat("hy-AM").format(Number(digits));
}

function priceDigits(value: string): number {
  return Number(value.replace(/\D/g, ""));
}

function formatAuctionDuration(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const restHours = hours % 24;
    if (restHours > 0 && rest > 0) {
      return `${days} օր ${restHours} ժամ ${rest} րոպե`;
    }
    if (restHours > 0) return `${days} օր ${restHours} ժամ`;
    if (rest > 0) return `${days} օր ${rest} րոպե`;
    return `${days} օր`;
  }
  if (hours > 0 && rest > 0) return `${hours} ժամ ${rest} րոպե`;
  if (hours > 0) return `${hours} ժամ`;
  return `${rest} րոպե`;
}

function remainingLabel(targetIso: string | null, now: number): string {
  if (!targetIso) return "—";
  const ms = new Date(targetIso).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return "00:00:00";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function isBidStatus(value: string): value is BidStatus {
  return value in BID_STATUS_LABEL;
}

export function TenderAuctionRoom({ tenderId, initial, serverNow }: Props) {
  const [state, setState] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [price, setPrice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/tenders/${tenderId}/auction`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = (await res.json()) as AuctionState;
    setState(data);
  }, [tenderId]);

  useEffect(() => {
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(() => {
      void refresh();
    }, 4000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [refresh]);

  async function lowerPrice() {
    const next = priceDigits(price);
    if (!Number.isFinite(next) || next <= 0 || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tenders/${tenderId}/bids`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price: next }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        const message =
          data?.error === "PRICE_NOT_LOWER"
            ? "Նոր գինը պետք է լինի ընթացիկ նվազագույնից ցածր։"
            : data?.error === "AUCTION_NOT_LIVE"
              ? "Գինը կարելի է իջեցնել միայն մրցույթի ընթացքում։"
              : "Գինը չի պահպանվել։ Նորից փորձեք։";
        toastError("Գինը չի իջեցվել", message);
        await refresh();
        return;
      }
      toastSuccess(
        "Գինը իջեցված է",
        "Եթե ձեր գինը ամենացածրն է, այն կերևա որպես ընթացիկ նվազագույն։",
      );
      setPrice("");
      await refresh();
    } catch {
      toastError("Ցանցի խնդիր", "Կապակցումը ընդհատվեց։");
    } finally {
      setSubmitting(false);
    }
  }

  const countdownTarget =
    state.phase === "upcoming" ? state.startsAt : state.endsAt;
  const countdownCaption =
    state.phase === "upcoming"
      ? "Մինչև մեկնարկ"
      : state.phase === "live"
        ? "Մինչև ավարտ"
        : "Կարգավիճակ";
  const phaseLabel =
    state.phase === "upcoming"
      ? "Սպասում է մեկնարկին"
      : state.phase === "live"
        ? "Ընթանում է"
        : state.phase === "ended"
          ? "Ավարտվել է"
          : "Ժամանակացույց չկա";
  const durationLabel = formatAuctionDuration(state.durationMinutes);
  const bidStatus = state.myBid?.status;
  const bidStatusLabel =
    bidStatus && isBidStatus(bidStatus) ? BID_STATUS_LABEL[bidStatus] : null;
  const bidStatusBadge =
    bidStatus && isBidStatus(bidStatus) ? BID_STATUS_BADGE[bidStatus] : null;

  return (
    <div className="space-y-6">
      <section className="rounded-4xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-700">
            Մրցույթի սենյակ
          </p>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ring-1 ${PHASE_BADGE[state.phase]}`}
          >
            {phaseLabel}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
          {state.title}
        </h1>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 px-4 py-4 ring-1 ring-slate-200">
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
              {countdownCaption}
            </p>
            <p
              className={`mt-1 flex items-center gap-2 text-2xl font-black tabular-nums text-slate-950 ${
                state.phase === "ended" ? "" : "font-mono"
              }`}
            >
              <Timer className="size-5 text-amber-700" aria-hidden />
              {state.phase === "ended"
                ? "Ավարտվել է"
                : remainingLabel(countdownTarget, now)}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50 px-4 py-4 ring-1 ring-amber-200">
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-800">
              Ընթացիկ նվազագույն
            </p>
            <p className="mt-1 text-2xl font-black text-amber-950">
              {state.lowestPrice != null
                ? formatAmd(state.lowestPrice)
                : state.phase === "upcoming"
                  ? "Կբացվի մեկնարկին"
                  : "Դեռ չկա"}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 px-4 py-4 ring-1 ring-slate-200">
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
              Մասնակիցներ
            </p>
            <p className="mt-1 text-2xl font-black text-slate-950">
              {state.participantCount}
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm font-semibold leading-relaxed text-slate-600">
          Մեկնարկ՝ {state.startsAt ? formatDateTime(state.startsAt) : "նշված չէ"} ·
          Ավարտ՝ {state.endsAt ? formatDateTime(state.endsAt) : "նշված չէ"}
          {durationLabel ? ` · Տևողություն՝ ${durationLabel}` : ""}
        </p>
      </section>

      {state.myBid ? (
        <section className="rounded-4xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black text-slate-950">
              Ձեր մասնակցությունը
            </h2>
            {bidStatusLabel && bidStatusBadge ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${bidStatusBadge}`}
              >
                {bidStatusLabel}
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-600">
            Ձեր ընթացիկ գինը՝{" "}
            <span className="font-black text-slate-950">
              {formatAmd(state.myBid.price)}
            </span>
            {state.myBid.timelineDays
              ? ` · Կատարման ժամկետ՝ ${state.myBid.timelineDays} օր`
              : ""}
          </p>

          {state.canLower ? (
            <div className="mt-5 space-y-3">
              <label
                htmlFor="auction-lower-price"
                className="text-xs font-black uppercase tracking-[0.14em] text-slate-600"
              >
                Նոր, ավելի ցածր գին (֏)
              </label>
              <input
                id="auction-lower-price"
                inputMode="numeric"
                value={price}
                disabled={submitting}
                onChange={(e) => setPrice(formatPrice(e.target.value))}
                placeholder={
                  state.lowestPrice != null
                    ? `Պետք է լինի ${formatAmd(state.lowestPrice)}-ից ցածր`
                    : "Օրինակ՝ 170 000"
                }
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base font-bold text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-200 disabled:opacity-60"
              />
              <p className="text-xs font-semibold leading-relaxed text-slate-500">
                Յուրաքանչյուր նոր գին պետք է լինի ընթացիկ նվազագույնից ցածր։
                Օրինակ՝ 200 000 ֏-ից հետո կարող եք առաջարկել 180 000 ֏, ապա 170
                000 ֏։ Լրացուցիչ մուտքի վճար չի գանձվում։
              </p>
              <button
                type="button"
                disabled={submitting || priceDigits(price) <= 0}
                onClick={() => void lowerPrice()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-amber-600 px-5 py-3 text-sm font-black text-white transition hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <TrendingDown className="size-4" aria-hidden />
                )}
                Իջեցնել գինը
              </button>
            </div>
          ) : state.phase === "upcoming" ? (
            <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-950 ring-1 ring-amber-200">
              Դուք արդեն մասնակցում եք այս մրցույթին։ Մեկնարկից հետո կարող եք
              իջեցնել գինը՝ առանց նոր մուտքի վճարի։
            </p>
          ) : (
            <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-semibold leading-relaxed text-slate-600 ring-1 ring-slate-200">
              Մրցույթն ավարտվել է։ Պատվիրատուն կծանոթանա մասնակիցների
              նամակներին, ժամկետներին և ֆայլերին, ապա կընտրի կատարողին։
            </p>
          )}
        </section>
      ) : (
        <section className="rounded-4xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7">
          <p className="text-sm font-semibold leading-relaxed text-slate-600">
            Մրցույթին մասնակցելու համար նախ պետք է հերթագրվել, վճարել մուտքի
            վճարը և կցել նամակն ու ֆայլերը։
          </p>
          {state.canRegister ? (
            <Link
              href={ROUTES.tenderApply(tenderId)}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-2xl bg-amber-600 px-5 py-3 text-sm font-black text-white transition hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Հերթագրվել և մասնակցել
            </Link>
          ) : null}
        </section>
      )}
    </div>
  );
}
