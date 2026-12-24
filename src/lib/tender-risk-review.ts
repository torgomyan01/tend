const DAY_MS = 24 * 60 * 60 * 1000;

export const CONTRACT_ACCEPT_HOURS = 48;

export function contractExpiresAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + CONTRACT_ACCEPT_HOURS * 60 * 60 * 1000);
}

/** Նոր կամ դեռ չստուգված պատվիրատուի մրցույթը մնում է մոդերացիայի հերթում։ */
export function tenderNeedsManualReview(input: {
  accountCreatedAt: Date;
  identityVerified: boolean;
  previousPublishedCount: number;
  now?: Date;
}): boolean {
  const now = input.now ?? new Date();
  const accountAgeMs = now.getTime() - input.accountCreatedAt.getTime();
  if (accountAgeMs < 7 * DAY_MS) {
    return true;
  }
  if (!input.identityVerified && input.previousPublishedCount === 0) {
    return true;
  }
  return false;
}

/** Կասկածելի առաջարկը չի երևում պատվիրատուին, մինչև ադմինը չստուգի։ */
export function bidNeedsManualReview(input: {
  accountCreatedAt: Date;
  identityVerified: boolean;
  previousAcceptedOrShortlistedCount: number;
  rejectedBidCount: number;
  price: number;
  budgetMin: number | null;
  budgetMax: number | null;
  now?: Date;
}): boolean {
  const now = input.now ?? new Date();
  const accountAgeMs = now.getTime() - input.accountCreatedAt.getTime();
  if (input.rejectedBidCount >= 2) {
    return true;
  }
  if (
    accountAgeMs < 3 * DAY_MS &&
    !input.identityVerified &&
    input.previousAcceptedOrShortlistedCount === 0
  ) {
    return true;
  }
  if (
    input.budgetMax !== null &&
    input.budgetMax > 0 &&
    input.price > input.budgetMax * 3
  ) {
    return true;
  }
  if (
    input.budgetMin !== null &&
    input.budgetMin > 0 &&
    input.price < input.budgetMin * 0.15
  ) {
    return true;
  }
  return false;
}
