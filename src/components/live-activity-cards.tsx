"use client";

import { ArrowRight, Radio, Timer, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatAmd } from "@/lib/format";
import {
  liveActivityCountdownPrefix,
  liveActivityCountdownTarget,
  liveActivityCta,
  liveActivityHint,
  liveActivityRoleLabel,
  type LiveActivityItem,
} from "@/lib/live-activity-copy";
import {
  COUNTDOWN_BAR_STYLES,
  formatOwnerBarCountdown,
  getCountdownUrgency,
} from "@/lib/tender-countdown-urgency";

type Props = {
  items: LiveActivityItem[];
  heading: string;
  description: string;
  generatedAt: number;
};

function remainingFor(item: LiveActivityItem, now: number): number | null {
  const target = liveActivityCountdownTarget(item);
  if (!target) return null;
  const ms = new Date(target).getTime() - now;
  return Number.isNaN(ms) ? null : ms;
}

export function LiveActivityCards({
  items,
  heading,
  description,
  generatedAt,
}: Props) {
  const [now, setNow] = useState(generatedAt);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (items.length === 0) return null;

  return (
    <section
      className="overflow-hidden rounded-4xl bg-white shadow-[0_8px_40px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-200/80"
      aria-labelledby="live-activity-heading"
    >
      <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.16em] text-emerald-700">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75 motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-600" />
            </span>
            Կենդանի ակտիվություն
          </p>
          <h2
            id="live-activity-heading"
            className="mt-1 text-xl font-black tracking-tight text-slate-950 sm:text-2xl"
          >
            {heading}
          </h2>
          <p className="mt-1 text-sm font-semibold text-slate-500">{description}</p>
        </div>
      </div>

      <ul className="divide-y divide-slate-100">
        {items.map((item) => (
          <LiveActivityCardRow key={`${item.role}-${item.id}`} item={item} now={now} />
        ))}
      </ul>
    </section>
  );
}

function LiveActivityCardRow({
  item,
  now,
}: {
  item: LiveActivityItem;
  now: number;
}) {
  const remainingMs = remainingFor(item, now);
  const urgency =
    item.phase === "awaiting_choice"
      ? "ended"
      : getCountdownUrgency(remainingMs);
  const styles = COUNTDOWN_BAR_STYLES[urgency];
  const countdown = useMemo(() => {
    if (item.phase === "awaiting_choice") return "Ավարտված";
    if (remainingMs == null) return "—";
    if (remainingMs <= 0) {
      return item.phase === "upcoming" ? "Մեկնարկ" : "Ավարտված";
    }
    return formatOwnerBarCountdown(remainingMs);
  }, [item.phase, remainingMs]);

  return (
    <li>
      <Link
        href={item.href}
        className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:px-6"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
            {liveActivityRoleLabel(item.role)}
          </p>
          <p className="mt-1 truncate text-base font-black text-slate-950">
            {item.title}
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-500">
            {liveActivityHint(item)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1">
              <Users className="size-3.5" aria-hidden />
              {item.participantCount} մասնակից
            </span>
            {item.lowestPrice != null ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-amber-900">
                <Wallet className="size-3.5" aria-hidden />
                {formatAmd(item.lowestPrice)}
              </span>
            ) : null}
            {item.role === "provider" && item.myPrice != null ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-sky-900">
                Ձեր գինը {formatAmd(item.myPrice)}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span
            className={[
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs font-black tabular-nums",
              styles.badge,
              urgency === "calm" ? "bg-emerald-700 text-white" : "",
              urgency === "warn" ? "bg-amber-500 text-amber-950" : "",
              urgency === "critical" ? "bg-rose-600 text-white" : "",
              urgency === "ended" ? "bg-slate-800 text-white" : "",
            ].join(" ")}
          >
            {item.phase === "live" ? (
              <Radio className="size-3.5" aria-hidden />
            ) : (
              <Timer className="size-3.5" aria-hidden />
            )}
            <span>
              {liveActivityCountdownPrefix(item)} {countdown}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-black text-slate-800">
            {liveActivityCta(item)}
            <ArrowRight className="size-4" aria-hidden />
          </span>
        </div>
      </Link>
    </li>
  );
}
