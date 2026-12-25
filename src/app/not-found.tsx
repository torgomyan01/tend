import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ROUTES } from "@/lib/routes";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#f7f4ee] text-slate-950">
      <SiteHeader />
      <main className="site-container py-16 sm:py-24">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-700">
          404
        </p>
        <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
          Այս էջը չի գտնվել
        </h1>
        <p className="mt-4 max-w-xl text-base leading-7 text-slate-600">
          Հղումը կարող է հնացած լինել, կամ էջը այլևս հասանելի չէ։ Կարող եք
          վերադառնալ գլխավոր էջ կամ բացել մրցույթների ցանկը։
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={ROUTES.home}
            className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-slate-800"
          >
            Գլխավոր
          </Link>
          <Link
            href={ROUTES.tenders}
            className="inline-flex items-center justify-center rounded-full bg-white px-5 py-3 text-sm font-black text-slate-800 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            Մրցույթներ
          </Link>
        </div>
      </main>
    </div>
  );
}
