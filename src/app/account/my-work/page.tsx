import { BriefcaseBusiness, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { authOptions } from "@/lib/auth";
import { formatAmd } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import { NOINDEX_NOFOLLOW } from "@/lib/seo/site";
import { TENDER_STATUS_BADGE, TENDER_STATUS_LABEL } from "@/lib/tender-status";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Իմ աշխատանքները",
  robots: NOINDEX_NOFOLLOW,
};

export default async function AccountMyWorkPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect(
      `${ROUTES.login}?callbackUrl=${encodeURIComponent(ROUTES.accountMyWork)}`,
    );
  }

  const userId = session.user.id;

  const [asProvider, asClient] = await Promise.all([
    prisma.bid.findMany({
      where: {
        providerId: userId,
        status: "ACCEPTED",
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: {
        id: true,
        price: true,
        tender: {
          select: {
            id: true,
            title: true,
            city: true,
            status: true,
          },
        },
      },
    }),
    prisma.tender.findMany({
      where: {
        clientId: userId,
        status: { in: ["AWARDED", "COMPLETED"] },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: {
        id: true,
        title: true,
        city: true,
        status: true,
        awardedBid: { select: { price: true } },
      },
    }),
  ]);

  const rows = [
    ...asProvider.map((bid) => ({
      key: `provider-${bid.id}`,
      href: ROUTES.tenderDetail(bid.tender.id),
      title: bid.tender.title,
      city: bid.tender.city,
      status: bid.tender.status,
      role: "Դուք կատարող եք",
      price: Number(bid.price),
    })),
    ...asClient.map((tender) => ({
      key: `client-${tender.id}`,
      href: ROUTES.tenderDetail(tender.id),
      title: tender.title,
      city: tender.city,
      status: tender.status,
      role: "Դուք պատվիրատու եք",
      price: tender.awardedBid ? Number(tender.awardedBid.price) : null,
    })),
  ];

  return (
    <div className="min-h-screen bg-[#f7f4ee] text-slate-950">
      <SiteHeader />
      <main className="site-container pb-16 pt-4">
        <div className="mb-6 overflow-hidden rounded-4xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7">
          <p className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-amber-700">
            <BriefcaseBusiness className="size-4" />
            Աշխատանք
          </p>
          <h1 className="mt-3 text-3xl font-black tracking-tight">
            Իմ աշխատանքները
          </h1>
          <p className="mt-2 max-w-2xl text-sm font-semibold leading-6 text-slate-600">
            Այստեղ երևում են այն մրցույթները, որտեղ կատարողն արդեն ընտրված է՝
            ձեր պատվերները և ձեր ստանձնած աշխատանքները։
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-4xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
            <p className="text-lg font-black text-slate-950">
              Դեռ ընթացիկ աշխատանք չկա
            </p>
            <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-6 text-slate-600">
              Երբ պատվիրատուն ընտրի կատարողին, աշխատանքը կհայտնվի այստեղ։ Մինչ
              այդ կարող եք հետևել ձեր մրցույթներին կամ հերթագրումներին։
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={ROUTES.myTenders}
                className="inline-flex rounded-full bg-slate-950 px-5 py-3 text-sm font-black text-white"
              >
                Իմ մրցույթները
              </Link>
              <Link
                href={ROUTES.registeredTenders}
                className="inline-flex rounded-full bg-white px-5 py-3 text-sm font-black text-slate-800 ring-1 ring-slate-200"
              >
                Հերթագրված մրցույթներ
              </Link>
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.key}>
                <Link
                  href={row.href}
                  className="flex items-center justify-between gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${TENDER_STATUS_BADGE[row.status]}`}
                      >
                        {TENDER_STATUS_LABEL[row.status]}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        {row.role}
                      </span>
                    </span>
                    <span className="mt-2 block truncate text-base font-black text-slate-950">
                      {row.title}
                    </span>
                    <span className="mt-1 block text-sm font-semibold text-slate-500">
                      {row.city?.trim() || "Վայրը նշված չէ"}
                      {row.price != null ? ` · ${formatAmd(row.price)}` : ""}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
