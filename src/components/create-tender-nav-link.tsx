import { Plus } from "lucide-react";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";

type Props = {
  isLoggedIn: boolean;
  className?: string;
};

/** Navbar shortcut to create a tender (mobile + desktop). */
export function CreateTenderNavLink({ isLoggedIn, className = "" }: Props) {
  if (!isLoggedIn) {
    return null;
  }

  return (
    <Link
      href={ROUTES.createTender}
      title="Տեղադրել մրցույթ"
      aria-label="Տեղադրել մրցույթ"
      className={`relative grid size-11 place-items-center rounded-2xl bg-slate-950 text-white shadow-sm ring-1 ring-slate-950 transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md ${className}`}
    >
      <Plus className="size-5" aria-hidden="true" />
    </Link>
  );
}
