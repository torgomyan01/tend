"use client";

import { ChevronLeft, ChevronRight, Radio, Timer } from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  liveActivityCountdownPrefix,
  liveActivityCountdownTarget,
  liveActivityHint,
  type LiveActivityItem,
} from "@/lib/live-activity-copy";
import {
  COUNTDOWN_BAR_STYLES,
  formatOwnerBarCountdown,
  getCountdownUrgency,
} from "@/lib/tender-countdown-urgency";

const BAR_HEIGHT_PX = 44;
const LIST_REFRESH_MS = 30_000;

function isLiveActivityItem(value: unknown): value is LiveActivityItem {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<LiveActivityItem>;
  return typeof row.id === "string" && typeof row.title === "string";
}

export function OwnerLiveTenderBar() {
  const { status } = useSession();
  const [tenders, setTenders] = useState<LiveActivityItem[]>([]);
  const [index, setIndex] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const expiredTargetRef = useRef<string | null>(null);

  const loadList = useCallback(async () => {
    if (status !== "authenticated") {
      setTenders([]);
      setLoaded(true);
      return;
    }
    try {
      const res = await fetch("/api/account/live-tenders", { cache: "no-store" });
      if (!res.ok) {
        setTenders([]);
        return;
      }
      const data = (await res.json()) as { tenders?: unknown };
      const list = Array.isArray(data.tenders)
        ? data.tenders.filter(isLiveActivityItem)
        : [];
      setTenders(list);
      setIndex((prev) => (list.length === 0 ? 0 : Math.min(prev, list.length - 1)));
    } catch {
      setTenders([]);
    } finally {
      setLoaded(true);
    }
  }, [status]);

  useEffect(() => {
    void loadList();
    if (status !== "authenticated") return;
    const id = window.setInterval(() => void loadList(), LIST_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadList, status]);

  const active = tenders.length > 0 ? tenders[index] ?? tenders[0] : null;
  const targetIso = active ? liveActivityCountdownTarget(active) : null;

  useEffect(() => {
    if (!targetIso) {
      setRemainingMs(null);
      return;
    }
    const end = new Date(targetIso).getTime();
    if (Number.isNaN(end)) {
      setRemainingMs(null);
      return;
    }
    expiredTargetRef.current = null;

    const tick = () => {
      const next = end - Date.now();
      setRemainingMs(next);
      if (next <= 0 && expiredTargetRef.current !== targetIso) {
        expiredTargetRef.current = targetIso;
        void loadList();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [targetIso, loadList]);

  const urgency =
    active?.phase === "awaiting_choice"
      ? "ended"
      : getCountdownUrgency(remainingMs);
  const styles = COUNTDOWN_BAR_STYLES[urgency];

  const countdownLabel = useMemo(() => {
    if (!active) return "—";
    if (active.phase === "awaiting_choice") return "Ընտրություն";
    if (remainingMs === null) return "—";
    if (remainingMs <= 0) {
      return active.phase === "upcoming" ? "Մեկնարկ" : "Ավարտված";
    }
    return formatOwnerBarCountdown(remainingMs);
  }, [active, remainingMs]);

  const visible = status === "authenticated" && loaded && tenders.length > 0;

  useEffect(() => {
    const root = document.documentElement;
    if (visible) {
      root.style.setProperty("--owner-live-bar-height", `${BAR_HEIGHT_PX}px`);
      document.body.classList.add("has-owner-live-bar");
    } else {
      root.style.removeProperty("--owner-live-bar-height");
      document.body.classList.remove("has-owner-live-bar");
    }
    return () => {
      root.style.removeProperty("--owner-live-bar-height");
      document.body.classList.remove("has-owner-live-bar");
    };
  }, [visible]);

  if (!visible || !active) {
    return null;
  }

  const hasMultiple = tenders.length > 1;
  const hint = liveActivityHint(active);
  const prefix = liveActivityCountdownPrefix(active);

  return (
    <div
      className={[
        "fixed inset-x-0 top-0 z-[70] border-b shadow-md",
        styles.bar,
      ].join(" ")}
      style={{ minHeight: BAR_HEIGHT_PX }}
      role="region"
      aria-label="Ընթացիկ մրցույթի ակտիվություն"
    >
      <div className="flex h-11 items-stretch sm:h-[44px]">
        {hasMultiple ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIndex((i) => (i - 1 + tenders.length) % tenders.length);
            }}
            className="grid w-11 shrink-0 place-items-center border-r border-white/15 transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60"
            aria-label="Նախորդ ընթացիկ մրցույթ"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
        ) : null}

        <Link
          href={active.href}
          className="flex min-w-0 flex-1 items-center gap-2 px-3 transition hover:bg-black/10 sm:gap-3 sm:px-4"
        >
          <span className="relative flex size-4 shrink-0 items-center justify-center">
            {active.phase === "live" ? (
              <span className="absolute inline-flex size-4 animate-ping rounded-full bg-white/50 motion-reduce:hidden" />
            ) : null}
            <Radio className="relative size-4 opacity-90" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 text-left">
            <p className="truncate text-xs font-black leading-tight sm:text-sm">
              {active.title}
            </p>
            {hint ? (
              <p className="truncate text-[10px] font-semibold opacity-85 sm:text-[11px]">
                {hint}
              </p>
            ) : null}
          </div>
          <span
            className={[
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-black tabular-nums sm:text-xs",
              styles.badge,
            ].join(" ")}
          >
            <Timer className="size-3.5 shrink-0 opacity-90" aria-hidden />
            <span className="hidden sm:inline">{prefix}</span>
            <span>{countdownLabel}</span>
          </span>
        </Link>

        {hasMultiple ? (
          <>
            <div
              className="hidden items-center border-l border-white/15 px-2 text-[10px] font-black tabular-nums opacity-90 sm:flex"
              aria-live="polite"
            >
              {index + 1}/{tenders.length}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIndex((i) => (i + 1) % tenders.length);
              }}
              className="grid w-11 shrink-0 place-items-center border-l border-white/15 transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60"
              aria-label="Հաջորդ ընթացիկ մրցույթ"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
