import { ChevronDown, HelpCircle } from "lucide-react";
import { SupportContactLinks } from "@/components/support-contact-links";

export const HOME_FAQ_ITEMS = [
  {
    q: "Որքա՞ն արժե մրցույթ տեղադրելը։",
    a: "Մրցույթ տեղադրելը պատվիրատուի համար ամբողջությամբ անվճար է։ Պատվիրատուն հարթակին չի վճարում կատարող ընտրելու համար։ Մասնագետը վճարում է միայն մրցույթին մասնակցելու մուտքի վճարը։",
  },
  {
    q: "Ինչպե՞ս է աշխատում կենդանի մրցույթը։",
    a: "Մասնագետները նախապես հերթագրվում են և վճարում մուտքի վճարը մեկ անգամ։ Մրցույթի ընթացքում երևում է միայն ընթացիկ նվազագույն գինը, և մասնակիցները կարող են իջեցնել իրենց գինը։ Ավարտից հետո պատվիրատուն կարդում է նյութերը և ընտրում կատարողին։",
  },
  {
    q: "Ինչպե՞ս կարող եմ վստահել մասնագետին։",
    a: "Մասնագետները ունեն իրական պրոֆիլներ՝ վարկանիշով, ավարտված մրցույթներով և կարծիքներով։ Կարող եք տեսնել նրանց պորտֆոլիոն և մինչև ընտրությունը հարցեր ուղարկել։",
  },
  {
    q: "Ի՞նչ է լինում, եթե մասնագետը չի կատարում աշխատանքը։",
    a: "Կարող եք բողոք ուղարկել։ Թիմը ստուգում է գործը և անհրաժեշտության դեպքում սահմանափակում է խախտող մասնագետի հաշիվը։",
  },
  {
    q: "Ե՞րբ է վճարում մասնագետը։",
    a: "Մասնագետը վճարում է մուտքի վճարը մեկ անգամ՝ հերթագրվելիս։ Հետո կարող է մի քանի անգամ իջեցնել գինը առանց նոր վճարի։ Ամեն ամիս առաջին 2 մասնակցությունն անվճար է։",
  },
  {
    q: "Կարո՞ղ եմ խմբագրել արդեն տեղադրված մրցույթը։",
    a: "Այո, քանի դեռ առաջարկներ չկան՝ կարող եք ազատ խմբագրել մրցույթը։ Առաջարկներից հետո խմբագրելի են մնում միայն սահմանափակ դաշտեր՝ որպեսզի պայմանները չփոխվեն մասնակիցների համար։",
  },
] as const;

const faqItems = HOME_FAQ_ITEMS;

export function HomeFaq() {
  return (
    <section
      id="faq"
      className="site-container py-14 sm:py-20"
    >
      <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-black uppercase tracking-[0.2em] text-amber-800">
            <HelpCircle className="size-3.5" />
            Հաճախ տրվող հարցեր
          </span>
          <h2 className="mt-5 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl lg:text-5xl">
            Ամեն ինչ, ինչ պետք է իմանաք՝ սկսելուց առաջ։
          </h2>
          <p className="mt-5 text-base leading-7 text-slate-600 sm:text-lg">
            Չե՞ք գտել ձեր հարցի պատասխանը։ Զանգահարեք կամ գրեք մեզ՝ կպատասխանենք
            24 ժամվա ընթացքում։
          </p>
          <div className="mt-6 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
            <SupportContactLinks showLabel />
          </div>
        </div>

        <div className="space-y-3">
          {faqItems.map((item, index) => (
            <details
              key={item.q}
              className="group rounded-3xl bg-white p-1 shadow-sm ring-1 ring-slate-200 transition open:ring-amber-300 open:shadow-lg"
              {...(index === 0 ? { open: true } : {})}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-5 py-5 text-left text-base font-black text-slate-950 sm:text-lg">
                <span className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-2xl bg-slate-100 text-xs font-black text-slate-500 group-open:bg-amber-200 group-open:text-amber-900">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {item.q}
                </span>
                <ChevronDown className="size-5 shrink-0 text-slate-400 transition group-open:rotate-180 group-open:text-amber-700" />
              </summary>
              <p className="px-5 pb-5 text-sm leading-7 text-slate-600 sm:text-base">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
