import { ChevronRight, ClipboardList, Heart } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { RegisteredTenderCard } from "@/components/registered-tender-card";
import { SiteHeader } from "@/components/site-header";
import { ensureUserAuctionNotifications } from "@/lib/auction-live-notify";
import { authOptions } from "@/lib/auth";
import { getAuctionPhase, type AuctionPhase } from "@/lib/auction-schedule";
import { formatNumber } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import { NOINDEX_NOFOLLOW } from "@/lib/seo/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Հերթագրված մրցույթներ",
  robots: NOINDEX_NOFOLLOW,
};

const PHASE_ORDER: Record<AuctionPhase, number> = {
  live: 0,
  upcoming: 1,
  unscheduled: 2,
  ended: 3,
};

const FILTERS = [
  { value: "all", label: "Բոլորը" },
  { value: "live", label: "Ընթացիկ" },
  { value: "upcoming", label: "Մեկնարկին սպասող" },
  { value: "ended", label: "Ավարտված" },
] as const;

type FilterValue = (typeof FILTERS)[number]["value"];

function parseFilter(raw: string | undefined): FilterValue {
  if (raw === "live" || raw === "upcoming" || raw === "ended") return raw;
  return "all";
}

function matchesFilter(phase: AuctionPhase, filter: FilterValue): boolean {
  if (filter === "all") return true;
  if (filter === "ended") return phase === "ended" || phase === "unscheduled";
  return phase === filter;
}

type Props = {
  searchParams: Promise<{ phase?: string }>;
};

export default async function RegisteredTendersPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect(
      `${ROUTES.login}?callbackUrl=${encodeURIComponent(ROUTES.registeredTenders)}`,
    );
  }

  const params = await searchParams;
  const filter = parseFilter(params.phase);
  const userId = session.user.id;
  await ensureUserAuctionNotifications(userId);
  const now = new Date();
  const bids = await prisma.bid.findMany({
    where: {
      providerId: userId,
      status: { not: "WITHDRAWN" },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: {
      tender: {
        select: {
          id: true,
          title: true,
          city: true,
          category: true,
          service: true,
          startsAt: true,
          endsAt: true,
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
        },
      },
    },
  });

  const likedIds = new Set(
    bids.length === 0
      ? []
      : (
          await prisma.tenderLike.findMany({
            where: {
              userId,
              tenderId: { in: bids.map((bid) => bid.tender.id) },
            },
            select: { tenderId: true },
          })
        ).map((row) => row.tenderId),
  );

  const rows = bids
    .map((bid) => ({
      bid,
      phase: getAuctionPhase({
        startsAt: bid.tender.startsAt,
        endsAt: bid.tender.endsAt,
        now,
      }),
    }))
    .sort((a, b) => PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase]);

  const counts = {
    all: rows.length,
    live: rows.filter((row) => row.phase === "live").length,
    upcoming: rows.filter((row) => row.phase === "upcoming").length,
    ended: rows.filter(
      (row) => row.phase === "ended" || row.phase === "unscheduled",
    ).length,
  };
  const visible = rows.filter((row) => matchesFilter(row.phase, filter));

  return (
    <div className="min-h-screen bg-[#f7f4ee] text-slate-950">
      <SiteHeader />
      <main className="site-container pb-16 pt-4">
        <div className="mb-6 overflow-hidden rounded-4xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-700">
                Մասնակցություն
              </p>
              <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                Հերթագրված մրցույթներ
              </h1>
              <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-600">
                Այստեղ են այն մրցույթները, որոնց արդեն մասնակցում եք։ Կարող եք
                վերադառնալ մրցույթի սենյակ կամ սրտիկով պահպանել մրցույթը «Իմ
                հավանածները» ցանկում։
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="rounded-full bg-slate-50 px-4 py-2 text-sm font-black text-slate-700 ring-1 ring-slate-200">
                Ընդհանուր՝ {formatNumber(rows.length)} մրցույթ
              </p>
              <Link
                href={ROUTES.likedTenders}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-black text-slate-700 ring-1 ring-slate-200 transition hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Heart className="size-4 text-rose-600" aria-hidden />
                Իմ հավանածները
              </Link>
            </div>
          </div>
        </div>

        {rows.length > 0 ? (
          <nav
            aria-label="Մրցույթների բաժիններ"
            className="mb-5 flex gap-2 overflow-x-auto pb-1"
          >
            {FILTERS.map((item) => {
              const href =
                item.value === "all"
                  ? ROUTES.registeredTenders
                  : `${ROUTES.registeredTenders}?phase=${item.value}`;
              const selected = filter === item.value;
              return (
                <Link
                  key={item.value}
                  href={href}
                  aria-current={selected ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-black ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    selected
                      ? "bg-slate-950 text-white ring-slate-950"
                      : "bg-white text-slate-700 ring-slate-200 hover:text-slate-950"
                  }`}
                >
                  {item.label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                      selected ? "bg-white/15" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {formatNumber(counts[item.value])}
                  </span>
                </Link>
              );
            })}
          </nav>
        ) : null}

        {rows.length === 0 ? (
          <section className="rounded-4xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200 sm:p-10">
            <ClipboardList
              className="mx-auto size-10 text-slate-300"
              aria-hidden
            />
            <h2 className="mt-4 text-lg font-black">
              Դեռ հերթագրված մրցույթներ չկան
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-relaxed text-slate-600">
              Ընտրեք մրցույթ, հերթագրվեք և վերադարձեք այստեղ՝ մրցույթի սենյակ
              մտնելու համար։
            </p>
            <Link
              href={ROUTES.tenders}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-black text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Դիտել մրցույթները
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </section>
        ) : visible.length === 0 ? (
          <section className="rounded-4xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
            <h2 className="text-lg font-black">Այս բաժնում մրցույթ չկա</h2>
            <p className="mt-2 text-sm font-semibold text-slate-600">
              Ընտրեք այլ բաժին կամ վերադարձեք բոլոր հերթագրված մրցույթներին։
            </p>
            <Link
              href={ROUTES.registeredTenders}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-black text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Ցուցադրել բոլորը
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </section>
        ) : (
          <ul className="space-y-4">
            {visible.map(({ bid }) => {
              const tender = bid.tender;
              return (
                <li key={bid.id}>
                  <RegisteredTenderCard
                    tenderId={tender.id}
                    title={tender.title}
                    category={tender.category}
                    service={tender.service}
                    city={tender.city}
                    startsAt={tender.startsAt?.toISOString() ?? null}
                    endsAt={tender.endsAt?.toISOString() ?? null}
                    imageUrl={tender.images[0]?.url ?? null}
                    price={Number(bid.price)}
                    timelineDays={bid.timelineDays}
                    bidStatus={bid.status}
                    initialLiked={likedIds.has(tender.id)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
