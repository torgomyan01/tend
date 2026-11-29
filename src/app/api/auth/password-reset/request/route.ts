import { NextResponse } from "next/server";
import { z } from "zod";
import { isDexatelConfigured, sendDexatelSms } from "@/lib/dexatel";
import {
  generateResetOtp,
  hashResetOtp,
  PASSWORD_RESET_OTP_TTL_MINUTES,
} from "@/lib/password-reset-otp";
import {
  formatArmenianPhoneDisplay,
  normalizeArmenianPhone,
} from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { escapeTelegramHtml, trySendTelegramMessage } from "@/lib/telegram";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  phone: z.string().trim().min(6).max(32),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  }

  const normalizedPhone = normalizeArmenianPhone(parsed.data.phone);
  if (!normalizedPhone) {
    return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  }

  // Phones are stored in display format (`+374 77 123 456`) by register/profile,
  // so match both the display and the normalized form.
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { phone: formatArmenianPhoneDisplay(normalizedPhone) },
        { phone: normalizedPhone },
      ],
    },
    select: {
      id: true,
      name: true,
      phone: true,
      telegramChatId: true,
      telegramVerifiedAt: true,
      isBlocked: true,
    },
  });

  if (!user) {
    return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });
  }

  if (user.isBlocked) {
    return NextResponse.json({ error: "USER_BLOCKED" }, { status: 403 });
  }

  const hasTelegram = Boolean(user.telegramChatId && user.telegramVerifiedAt);

  if (!hasTelegram && !isDexatelConfigured()) {
    return NextResponse.json({ error: "SMS_NOT_CONFIGURED" }, { status: 503 });
  }

  const code = generateResetOtp();
  const expiresAt = new Date(
    Date.now() + PASSWORD_RESET_OTP_TTL_MINUTES * 60 * 1000,
  );
  const hashedToken = hashResetOtp(user.id, code);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetToken: hashedToken,
      passwordResetTokenExpiresAt: expiresAt,
    },
  });

  if (hasTelegram && user.telegramChatId) {
    const namePart = user.name?.trim()
      ? `, ${escapeTelegramHtml(user.name.trim())}`
      : "";
    const text = [
      `<b>Tend.am · Գաղտնաբառի վերականգնում</b>`,
      ``,
      `Բարև${namePart}։`,
      `Ձեր վերիֆիկացման կոդն է՝ <code>${code}</code>`,
      ``,
      `Կոդը գործում է ${PASSWORD_RESET_OTP_TTL_MINUTES} րոպե։ Եթե դուք չեք հարցրել գաղտնաբառի վերականգնում, պարզապես անտեսեք այս հաղորդագրությունը։`,
    ].join("\n");

    const sent = await trySendTelegramMessage(user.telegramChatId, text);
    if (!sent) {
      return NextResponse.json(
        { error: "TELEGRAM_SEND_FAILED" },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      channel: "TELEGRAM" as const,
      expiresInSeconds: PASSWORD_RESET_OTP_TTL_MINUTES * 60,
    });
  }

  const smsText = `Tend.am՝ գաղտնաբառի վերականգնման կոդ՝ ${code}։ Գործում է ${PASSWORD_RESET_OTP_TTL_MINUTES} րոպե։`;
  const smsResult = await sendDexatelSms({
    to: normalizedPhone,
    text: smsText,
  });

  if (!smsResult.ok) {
    const status = smsResult.error === "NOT_CONFIGURED" ? 503 : 502;
    return NextResponse.json(
      {
        error:
          smsResult.error === "NOT_CONFIGURED"
            ? "SMS_NOT_CONFIGURED"
            : "SMS_SEND_FAILED",
      },
      { status },
    );
  }

  return NextResponse.json({
    ok: true,
    channel: "SMS" as const,
    expiresInSeconds: PASSWORD_RESET_OTP_TTL_MINUTES * 60,
  });
}
