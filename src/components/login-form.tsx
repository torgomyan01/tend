"use client";

import { Loader2, LockKeyhole, Phone } from "lucide-react";
import Link from "next/link";
import { getSession, signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AuthDivider, GoogleAuthButton } from "@/components/google-auth-button";
import { PhoneInput } from "@/components/phone-input";
import { ROUTES } from "@/lib/routes";
import { toastError, toastSuccess } from "@/lib/toast";

type Props = {
  googleEnabled?: boolean;
};

export function LoginForm({ googleEnabled = false }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = useMemo(() => {
    const raw = searchParams.get("callbackUrl");
    if (
      raw &&
      raw.startsWith("/") &&
      !raw.startsWith("//") &&
      !raw.includes("://")
    ) {
      return raw;
    }
    return ROUTES.home;
  }, [searchParams]);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const oauthError = searchParams.get("error");
    if (!oauthError) return;
    const messages: Record<string, string> = {
      OAuthAccountNotLinked:
        "Այս email-ով հաշիվ արդեն կա։ Մուտք գործեք հեռախոսով կամ օգտագործեք նույն Google հաշիվը։",
      AccessDenied: "Մուտքը մերժվել է։",
      Configuration: "Google մուտքը կարգավորված չէ սերվերի վրա։",
      Default: "Google մուտքը չհաջողվեց։ Կրկին փորձեք։",
    };
    const msg = messages[oauthError] ?? messages.Default;
    setError(msg);
    toastError("Google մուտք", msg);
  }, [searchParams]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const result = await signIn("credentials", {
      phone,
      password,
      redirect: false,
    });

    setIsSubmitting(false);

    if (!result || result.error) {
      setError("Սխալ հեռախոսահամար կամ գաղտնաբառ։");
      toastError("Մուտքը չհաջողվեց", "Սխալ հեռախոսահամար կամ գաղտնաբառ։");
      return;
    }

    const session = await getSession();
    if (session?.user && !session.user.accountVerified) {
      toastSuccess(
        "Մուտքը հաջողվեց",
        "Ավարտեք հաշվի վերիֆիկացիան՝ հարթակը օգտագործելու համար։",
      );
      router.push(
        `${ROUTES.accountVerify}?callbackUrl=${encodeURIComponent(callbackUrl)}`,
      );
      router.refresh();
      return;
    }

    toastSuccess("Բարի գալուստ", "Մուտքը հաջողվեց։");
    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <div>
      <GoogleAuthButton
        enabled={googleEnabled}
        label="Մուտք Google-ով"
        callbackUrl={callbackUrl}
      />
      {googleEnabled ? <AuthDivider /> : null}

      <form className="space-y-6" onSubmit={handleSubmit}>
        <label className="block">
          <span className="text-sm font-black text-slate-700">Հեռախոսահամար</span>
          <span className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-200">
            <Phone className="size-5 text-slate-400" />
            <PhoneInput value={phone} onValueChange={setPhone} required />
          </span>
        </label>

        <div className="block">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <label htmlFor="login-password" className="text-sm font-black text-slate-700">
              Գաղտնաբառ
            </label>
            <Link
              href={ROUTES.forgotPassword}
              className="text-sm font-black text-amber-700 transition hover:text-amber-800"
            >
              Մոռացե՞լ եք գաղտնաբառը
            </Link>
          </div>
          <span className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-200">
            <LockKeyhole className="size-5 text-slate-400" />
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Ձեր գաղտնաբառը"
              required
              className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
            />
          </span>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-3xl bg-red-50 p-4 text-sm font-bold text-red-700 ring-1 ring-red-100"
          >
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-4 text-base font-black text-white shadow-2xl shadow-slate-950/20 transition hover:-translate-y-1 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? <Loader2 className="size-5 animate-spin" /> : null}
          Մուտք գործել
        </button>
      </form>
    </div>
  );
}
