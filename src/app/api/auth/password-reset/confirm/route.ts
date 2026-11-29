import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword } from "@/lib/password";
import { verifyResetOtpHash } from "@/lib/password-reset-otp";
import {
  formatArmenianPhoneDisplay,
  normalizeArmenianPhone,
} from "@/lib/phone";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const otpConfirmSchema = z
  .object({
    phone: z.string().trim().min(6).max(32),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Code must be 6 digits"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(200),
    confirmPassword: z.string().min(8).max(200),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

const legacyTokenConfirmSchema = z
  .object({
    token: z.string().trim().min(10).max(200),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(200),
    confirmPassword: z.string().min(8).max(200),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const now = new Date();

  const otpParsed = otpConfirmSchema.safeParse(body);
  if (otpParsed.success) {
    const normalizedPhone = normalizeArmenianPhone(otpParsed.data.phone);
    if (!normalizedPhone) {
      return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: formatArmenianPhoneDisplay(normalizedPhone) },
          { phone: normalizedPhone },
        ],
      },
      select: {
        id: true,
        isBlocked: true,
        passwordResetToken: true,
        passwordResetTokenExpiresAt: true,
      },
    });

    if (
      !user ||
      user.isBlocked ||
      !user.passwordResetTokenExpiresAt ||
      user.passwordResetTokenExpiresAt <= now ||
      !verifyResetOtpHash(user.passwordResetToken, user.id, otpParsed.data.code)
    ) {
      return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: hashPassword(otpParsed.data.password),
          passwordResetToken: null,
          passwordResetTokenExpiresAt: null,
        },
      }),
      prisma.session.deleteMany({ where: { userId: user.id } }),
    ]);

    return NextResponse.json({ ok: true });
  }

  const legacyParsed = legacyTokenConfirmSchema.safeParse(body);
  if (!legacyParsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }

  const { token, password } = legacyParsed.data;
  const user = await prisma.user.findFirst({
    where: {
      passwordResetToken: token,
      passwordResetTokenExpiresAt: { gt: now },
      isBlocked: false,
    },
    select: { id: true },
  });

  if (!user) {
    return NextResponse.json({ error: "INVALID_TOKEN" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: hashPassword(password),
        passwordResetToken: null,
        passwordResetTokenExpiresAt: null,
      },
    }),
    prisma.session.deleteMany({ where: { userId: user.id } }),
  ]);

  return NextResponse.json({ ok: true });
}
