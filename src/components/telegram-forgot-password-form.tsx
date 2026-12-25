"use client";

import {
  CheckCircle2,
  KeyRound,
  Loader2,
  LockKeyhole,
  MessageSquare,
  Phone,
  RotateCcw,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PhoneInput } from "@/components/phone-input";
import { ROUTES } from "@/lib/routes";
import { toastError, toastSuccess } from "@/lib/toast";

type DeliveryChannel = "TELEGRAM" | "SMS";

const REQUEST_ERROR_MESSAGES: Record<string, string> = {
  INVALID_PHONE: "Մուտքագրեք վավեր հայկական հեռախոսահամար (+374 XX XXX XXX)։",
  USER_NOT_FOUND: "Այս հեռախոսահամարով գրանցված հաշիվ չի գտնվել։",
  USER_BLOCKED: "Այս հաշիվը արգելափակված է։ Կապվեք աջակցության հետ։",
  SMS_NOT_CONFIGURED:
    "Այս հաշիվը Telegram-ին կապված չէ, իսկ SMS-ով կոդ ուղարկելն այս պահին հնարավոր չէ։ Կապվեք աջակցության հետ։",
  SMS_SEND_FAILED: "Չհաջողվեց ուղարկել SMS կոդը։ Փորձեք մի փոքր ուշ։",
  TELEGRAM_SEND_FAILED:
    "Չհաջողվեց ուղարկել կոդը Telegram-ով։ Համոզվեք, որ բոտը չեք արգելափակել։",
};

export function TelegramForgotPasswordForm() {
  const [step, setStep] = useState<"phone" | "verify" | "done">("phone");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<DeliveryChannel | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  async function requestCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const res = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        channel?: DeliveryChannel;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        const msg =
          (data?.error && REQUEST_ERROR_MESSAGES[data.error]) ||
          "Չհաջողվեց ուղարկել վերիֆիկացման կոդը։ Փորձեք նորից։";
        setError(msg);
        toastError("Չհաջողվեց ուղարկել", msg);
        return;
      }

      const deliveredVia: DeliveryChannel = data.channel ?? "TELEGRAM";
      setChannel(deliveredVia);
      setStep("verify");
      setResendCooldown(60);

      toastSuccess(
        deliveredVia === "TELEGRAM"
          ? "Կոդը ուղարկված է Telegram-ով"
          : "Կոդը ուղարկված է ձեր հեռախոսահամարին",
        deliveredVia === "TELEGRAM"
          ? "Ստուգեք ձեր Telegram-ի հաղորդագրությունները։"
          : "Ստուգեք SMS-ները ձեր հեռախոսում։",
      );
    } catch {
      const msg = "Ցանցի խնդիր։ Փորձեք մի փոքր ուշ։";
      setError(msg);
      toastError("Ցանցի խնդիր", msg);
    } finally {
      setBusy(false);
    }
  }

  async function confirmReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanCode = code.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      const msg = "Մուտքագրեք 6-նիշ վերիֆիկացման կոդը։";
      setError(msg);
      toastError("Սխալ կոդ", msg);
      return;
    }

    if (password.length < 8) {
      const msg = "Նոր գաղտնաբառը պետք է լինի առնվազն 8 նիշ։";
      setError(msg);
      toastError("Սխալ գաղտնաբառ", msg);
      return;
    }

    if (password !== confirmPassword) {
      const msg = "Գաղտնաբառերը չեն համընկնում։";
      setError(msg);
      toastError("Սխալ գաղտնաբառ", msg);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          code: cleanCode,
          password,
          confirmPassword,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        const msg =
          data?.error === "INVALID_CODE"
            ? "Կոդը սխալ է կամ ժամկետանց։ Խնդրում ենք ստուգել կամ նոր կոդ ստանալ։"
            : "Չհաջողվեց թարմացնել գաղտնաբառը։ Փորձեք նորից։";
        setError(msg);
        toastError("Գաղտնաբառը չփոխվեց", msg);
        return;
      }

      setStep("done");
      setCode("");
      setPassword("");
      setConfirmPassword("");
      toastSuccess(
        "Գաղտնաբառը թարմացվեց",
        "Հիմա կարող եք մուտք գործել նոր գաղտնաբառով։",
      );
    } catch {
      const msg = "Ցանցի խնդիր։ Փորձեք մի փոքր ուշ։";
      setError(msg);
      toastError("Ցանցի խնդիր", msg);
    } finally {
      setBusy(false);
    }
  }

  if (step === "done") {
    return (
      <div className="space-y-5 rounded-3xl bg-emerald-50 p-6 ring-1 ring-emerald-200">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-700" />
          <div>
            <p className="text-base font-black text-emerald-950">
              Գաղտնաբառը հաջողությամբ թարմացվեց
            </p>
            <p className="mt-1 text-sm font-semibold text-emerald-800/90">
              Հիմա կարող եք մուտք գործել ձեր հաշիվ նոր գաղտնաբառով։
            </p>
          </div>
        </div>
        <Link
          href={ROUTES.login}
          className="inline-flex w-full items-center justify-center rounded-full bg-slate-950 px-6 py-4 text-base font-black text-white shadow-2xl shadow-slate-950/20 transition hover:-translate-y-1 hover:bg-slate-800"
        >
          Մուտք գործել
        </Link>
      </div>
    );
  }

  if (step === "verify") {
    return (
      <form className="space-y-5" onSubmit={(e) => void confirmReset(e)}>
        <div className="rounded-3xl bg-emerald-50 p-4 text-sm font-bold text-emerald-900 ring-1 ring-emerald-200">
          <div className="flex items-start gap-2">
            {channel === "TELEGRAM" ? (
              <Send className="mt-0.5 size-4 shrink-0 text-emerald-700" />
            ) : (
              <MessageSquare className="mt-0.5 size-4 shrink-0 text-emerald-700" />
            )}
            <div className="space-y-1">
              <p>
                {channel === "TELEGRAM"
                  ? "Կոդը ուղարկվել է ձեր Telegram-ին։"
                  : "Կոդը ուղարկվել է ձեր հեռախոսահամարին՝ SMS-ով։"}
              </p>
              <p className="text-xs font-semibold text-emerald-800/80">
                {channel === "TELEGRAM"
                  ? `Ստացող՝ Telegram (${phone})`
                  : `Ստացող՝ հեռախոս (${phone})`}
              </p>
            </div>
          </div>
        </div>

        <label className="block">
          <span className="text-sm font-black text-slate-700">
            Վերիֆիկացման կոդ (6 նիշ)
          </span>
          <span className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
            <KeyRound className="size-5 text-slate-400" />
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              required
              className="w-full bg-transparent text-base font-black tracking-[0.25em] outline-none placeholder:tracking-normal placeholder:font-semibold placeholder:text-slate-400"
            />
          </span>
        </label>

        <label className="block">
          <span className="text-sm font-black text-slate-700">Նոր գաղտնաբառ</span>
          <span className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
            <LockKeyhole className="size-5 text-slate-400" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Առնվազն 8 նիշ"
              minLength={8}
              required
              className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
            />
          </span>
        </label>

        <label className="block">
          <span className="text-sm font-black text-slate-700">
            Կրկնել գաղտնաբառը
          </span>
          <span className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
            <LockKeyhole className="size-5 text-slate-400" />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Կրկնել գաղտնաբառը"
              minLength={8}
              required
              className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
            />
          </span>
        </label>

        {error ? (
          <div className="rounded-3xl bg-red-50 p-4 text-sm font-bold text-red-700 ring-1 ring-red-100">
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-4 text-base font-black text-white shadow-2xl shadow-slate-950/20 transition hover:-translate-y-1 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-5 animate-spin" /> : null}
          Թարմացնել գաղտնաբառը
        </button>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm font-bold">
          <button
            type="button"
            disabled={busy || resendCooldown > 0}
            onClick={() => void requestCode()}
            className="inline-flex items-center gap-1.5 text-amber-700 transition hover:text-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="size-4" />
            {resendCooldown > 0
              ? `Նորից ուղարկել (${resendCooldown}վ)`
              : "Նորից ուղարկել կոդը"}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setStep("phone");
              setCode("");
              setError(null);
            }}
            className="text-slate-600 transition hover:text-slate-950"
          >
            Փոխել հեռախոսահամարը
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="space-y-6" onSubmit={(e) => void requestCode(e)}>
      <label className="block">
        <span className="text-sm font-black text-slate-700">Հեռախոսահամար</span>
        <span className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
          <Phone className="size-5 text-slate-400" />
          <PhoneInput value={phone} onValueChange={setPhone} required />
        </span>
      </label>

      <p className="rounded-2xl bg-slate-50 px-4 py-3 text-xs font-semibold leading-relaxed text-slate-600 ring-1 ring-slate-200">
        Եթե ձեր հաշիվը կապված է Telegram-ին, կոդը կստանաք Telegram-ով։ Հակառակ
        դեպքում կոդը կուղարկվի ձեր հեռախոսահամարին՝ SMS-ով։
      </p>

      {error ? (
        <div className="rounded-3xl bg-red-50 p-4 text-sm font-bold text-red-700 ring-1 ring-red-100">
          {error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-4 text-base font-black text-white shadow-2xl shadow-slate-950/20 transition hover:-translate-y-1 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="size-5 animate-spin" />
        ) : (
          <Send className="size-5" />
        )}
        Ստանալ վերիֆիկացման կոդը
      </button>

      <p className="text-center text-sm font-semibold text-slate-600">
        Հիշեցի՞ք գաղտնաբառը։{" "}
        <Link href={ROUTES.login} className="font-black text-amber-700">
          Մուտք գործել
        </Link>
      </p>
    </form>
  );
}
