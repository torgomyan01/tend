export type CountdownUrgency = "calm" | "warn" | "critical" | "ended";

const FIFTEEN_MIN_MS = 15 * 60 * 1000;
const TWENTY_FOUR_H_MS = 24 * 60 * 60 * 1000;

export function getCountdownUrgency(remainingMs: number | null): CountdownUrgency {
  if (remainingMs === null) return "calm";
  if (remainingMs <= 0) return "ended";
  if (remainingMs <= FIFTEEN_MIN_MS) return "critical";
  if (remainingMs <= TWENTY_FOUR_H_MS) return "warn";
  return "calm";
}

export const COUNTDOWN_BAR_STYLES: Record<
  CountdownUrgency,
  { bar: string; badge: string }
> = {
  calm: {
    bar: "bg-emerald-700 text-white border-emerald-800/40",
    badge: "bg-emerald-900/35 text-emerald-50",
  },
  warn: {
    bar: "bg-amber-500 text-amber-950 border-amber-600/40",
    badge: "bg-amber-900/20 text-amber-950",
  },
  critical: {
    bar: "bg-rose-600 text-white border-rose-700/50",
    badge: "bg-rose-900/35 text-rose-50 animate-pulse",
  },
  ended: {
    bar: "bg-slate-800 text-slate-100 border-slate-900/40",
    badge: "bg-slate-900/40 text-slate-200",
  },
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

/** Մեկ տող՝ սաճառիկ վահանակի համար (հայերեն կարճ պիտակներ) */
export function formatOwnerBarCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return "Ավարտված";

  const totalSec = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} օր`);
  if (days > 0 || hours > 0) parts.push(`${pad2(hours)}ժ`);
  parts.push(`${pad2(minutes)}ր`);
  parts.push(`${pad2(seconds)}վ`);
  return parts.join(" ");
}