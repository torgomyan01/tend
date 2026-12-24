/** Armenia has no DST; auction wall-clock is always Asia/Yerevan (UTC+4). */
export const AUCTION_TZ = "Asia/Yerevan";
export const AUCTION_UTC_OFFSET = "+04:00";

export const AUCTION_MIN_DURATION_HOURS = 1;
export const AUCTION_MAX_DURATION_HOURS = 48;
export const AUCTION_MIN_START_LEAD_MS = 10 * 60 * 1000;
export const AUCTION_MAX_START_AHEAD_MS = 90 * 24 * 60 * 60 * 1000;
export const AUCTION_ANTI_SNIPE_WINDOW_MS = 3 * 60 * 1000;
export const AUCTION_ANTI_SNIPE_EXTEND_MS = 3 * 60 * 1000;
export const AUCTION_MAX_ANTI_SNIPE_EXTRA_MS = 30 * 60 * 1000;

export const AUCTION_DURATION_PRESETS = [
  { value: 1, label: "1 ժամ" },
  { value: 2, label: "2 ժամ" },
  { value: 3, label: "3 ժամ" },
  { value: 6, label: "6 ժամ" },
  { value: 12, label: "12 ժամ" },
  { value: 24, label: "24 ժամ" },
] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export type AuctionPhase = "upcoming" | "live" | "ended" | "unscheduled";

export function parseYerevanDateTime(
  date: string,
  time: string,
): Date | null {
  if (!DATE_RE.test(date) || !TIME_RE.test(time)) {
    return null;
  }
  const parsed = new Date(`${date}T${time}:00${AUCTION_UTC_OFFSET}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function yerevanParts(value: Date): {
  date: string;
  time: string;
} {
  const formatted = new Intl.DateTimeFormat("sv-SE", {
    timeZone: AUCTION_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(value);
  const [datePart, timePart] = formatted.split(" ");
  return {
    date: datePart ?? "",
    time: (timePart ?? "16:00").slice(0, 5),
  };
}

export function toYerevanDateInput(value: Date): string {
  return yerevanParts(value).date;
}

export function toYerevanTimeInput(value: Date): string {
  return yerevanParts(value).time;
}

export function scheduleFromStored(params: {
  startsAt?: Date | null;
  auctionDurationMinutes?: number | null;
  draftDurationDays?: number | null;
}): {
  date: string;
  time: string;
  durationHours: number;
} {
  const fallback = defaultAuctionSchedule();
  const durationHours =
    params.auctionDurationMinutes && params.auctionDurationMinutes > 0
      ? Math.min(
          AUCTION_MAX_DURATION_HOURS,
          Math.max(
            AUCTION_MIN_DURATION_HOURS,
            Math.round(params.auctionDurationMinutes / 60),
          ),
        )
      : params.draftDurationDays &&
          params.draftDurationDays >= AUCTION_MIN_DURATION_HOURS &&
          params.draftDurationDays <= AUCTION_MAX_DURATION_HOURS
        ? params.draftDurationDays
        : fallback.durationHours;
  if (!params.startsAt) {
    return { ...fallback, durationHours };
  }
  return {
    date: toYerevanDateInput(params.startsAt),
    time: toYerevanTimeInput(params.startsAt),
    durationHours,
  };
}

export function defaultAuctionSchedule(now: Date = new Date()): {
  date: string;
  time: string;
  durationHours: number;
} {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return {
    date: toYerevanDateInput(tomorrow),
    time: "16:00",
    durationHours: 2,
  };
}

export function auctionEndsAt(startsAt: Date, durationMinutes: number): Date {
  return new Date(startsAt.getTime() + durationMinutes * 60 * 1000);
}

export function getAuctionPhase(params: {
  startsAt?: Date | null;
  endsAt?: Date | null;
  now?: Date;
}): AuctionPhase {
  const now = params.now ?? new Date();
  if (!params.startsAt && !params.endsAt) {
    return "unscheduled";
  }
  if (params.startsAt && now < params.startsAt) {
    return "upcoming";
  }
  if (params.endsAt && now >= params.endsAt) {
    return "ended";
  }
  return "live";
}

export function isAuctionLive(params: {
  startsAt?: Date | null;
  endsAt?: Date | null;
  now?: Date;
}): boolean {
  return getAuctionPhase(params) === "live";
}

export function resolveAuctionDurationMinutes(params: {
  durationMinutes?: number | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
}): number | null {
  if (params.durationMinutes && params.durationMinutes > 0) {
    return params.durationMinutes;
  }
  if (!params.startsAt || !params.endsAt) return null;
  const minutes = Math.round(
    (params.endsAt.getTime() - params.startsAt.getTime()) / 60_000,
  );
  return minutes > 0 ? minutes : null;
}

export function plannedAuctionEnd(params: {
  startsAt?: Date | null;
  endsAt?: Date | null;
  auctionDurationMinutes?: number | null;
}): Date | null {
  if (params.startsAt && params.auctionDurationMinutes) {
    return auctionEndsAt(params.startsAt, params.auctionDurationMinutes);
  }
  return params.endsAt ?? null;
}

export function nextAntiSnipeEndsAt(params: {
  startsAt?: Date | null;
  endsAt: Date;
  auctionDurationMinutes?: number | null;
  now?: Date;
}): Date | null {
  const now = params.now ?? new Date();
  const remaining = params.endsAt.getTime() - now.getTime();
  if (remaining <= 0 || remaining > AUCTION_ANTI_SNIPE_WINDOW_MS) {
    return null;
  }
  const plannedEnd = plannedAuctionEnd(params);
  const maxEnd = plannedEnd
    ? plannedEnd.getTime() + AUCTION_MAX_ANTI_SNIPE_EXTRA_MS
    : params.endsAt.getTime() + AUCTION_MAX_ANTI_SNIPE_EXTRA_MS;
  const extended = Math.min(
    params.endsAt.getTime() + AUCTION_ANTI_SNIPE_EXTEND_MS,
    maxEnd,
  );
  if (extended <= params.endsAt.getTime()) {
    return null;
  }
  return new Date(extended);
}

export type AuctionScheduleInput = {
  auctionDate?: string | null;
  auctionTime?: string | null;
  auctionDurationHours?: number | null;
};

export type ResolvedAuctionSchedule = {
  startsAt: Date | null;
  endsAt: Date | null;
  durationMinutes: number | null;
};

export function readAuctionScheduleFields(formData: FormData): AuctionScheduleInput {
  const hoursRaw = formData.get("auctionDurationHours");
  const hours =
    hoursRaw == null || String(hoursRaw).trim() === ""
      ? null
      : Number(hoursRaw);
  return {
    auctionDate: String(formData.get("auctionDate") ?? ""),
    auctionTime: String(formData.get("auctionTime") ?? ""),
    auctionDurationHours:
      hours != null && Number.isFinite(hours) ? hours : null,
  };
}

export function resolveAuctionSchedule(
  input: AuctionScheduleInput,
  options: { requireComplete: boolean; now?: Date },
):
  | { ok: true; schedule: ResolvedAuctionSchedule }
  | { ok: false; error: string } {
  const date = input.auctionDate?.trim() ?? "";
  const time = input.auctionTime?.trim() ?? "";
  const hours = input.auctionDurationHours;
  const now = options.now ?? new Date();

  const hasAny = Boolean(date || time || (hours != null && Number.isFinite(hours)));
  if (!hasAny && !options.requireComplete) {
    return {
      ok: true,
      schedule: { startsAt: null, endsAt: null, durationMinutes: null },
    };
  }

  if (
    hours == null ||
    !Number.isInteger(hours) ||
    hours < AUCTION_MIN_DURATION_HOURS ||
    hours > AUCTION_MAX_DURATION_HOURS
  ) {
    return { ok: false, error: "INVALID_AUCTION_DURATION" };
  }

  if (!date || !time) {
    if (!options.requireComplete) {
      return {
        ok: true,
        schedule: {
          startsAt: null,
          endsAt: null,
          durationMinutes: hours * 60,
        },
      };
    }
    return { ok: false, error: "AUCTION_START_REQUIRED" };
  }

  const startsAt = parseYerevanDateTime(date, time);
  if (!startsAt) {
    return { ok: false, error: "INVALID_AUCTION_START" };
  }

  if (options.requireComplete) {
    if (startsAt.getTime() < now.getTime() + AUCTION_MIN_START_LEAD_MS) {
      return { ok: false, error: "AUCTION_START_TOO_SOON" };
    }
    if (startsAt.getTime() > now.getTime() + AUCTION_MAX_START_AHEAD_MS) {
      return { ok: false, error: "AUCTION_START_TOO_FAR" };
    }
  }

  const durationMinutes = hours * 60;
  return {
    ok: true,
    schedule: {
      startsAt,
      endsAt: auctionEndsAt(startsAt, durationMinutes),
      durationMinutes,
    },
  };
}
