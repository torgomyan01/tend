import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

const OTP_PREFIX = "otp:";
export const PASSWORD_RESET_OTP_TTL_MINUTES = 10;

function getOtpSecret(): string {
  return process.env.NEXTAUTH_SECRET?.trim() || "tend-password-reset-otp";
}

/** Generates a cryptographically secure 6-digit numeric OTP code. */
export function generateResetOtp(): string {
  return String(randomInt(100000, 1000000));
}

/**
 * Produces a deterministic, per-user HMAC hash prefixed with `otp:`
 * so it fits into `User.passwordResetToken` (@unique) without storing plaintext.
 */
export function hashResetOtp(userId: string, code: string): string {
  const normalizedCode = code.trim();
  const digest = createHmac("sha256", getOtpSecret())
    .update(`${userId}:${normalizedCode}`)
    .digest("hex");
  return `${OTP_PREFIX}${digest}`;
}

export function verifyResetOtpHash(
  storedToken: string | null,
  userId: string,
  code: string,
): boolean {
  if (!storedToken || !storedToken.startsWith(OTP_PREFIX)) {
    return false;
  }
  const expected = hashResetOtp(userId, code);
  const a = Buffer.from(storedToken, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}
