import type { AuctionPhase } from "@/lib/auction-schedule";
import { findLiveActivityForUser } from "@/lib/live-activity";

export type OwnerLiveTenderRow = {
  id: string;
  title: string;
  endsAt: string | null;
  startsAt: string | null;
  phase: AuctionPhase;
};

/**
 * Պատվիրատուի «կենդանի» մրցույթներ՝ ACTIVE, առանց ընտրված կատարողի,
 * վերջնաժամկետը դեռ չի անցել (մեկնարկից առաջ կամ մրցույթի ընթացքում)։
 */
export async function findOwnerLiveTendersForBar(
  clientId: string,
  now: Date = new Date(),
): Promise<OwnerLiveTenderRow[]> {
  const items = await findLiveActivityForUser(clientId, now);
  return items
    .filter(
      (item) =>
        item.role === "owner" &&
        (item.phase === "live" || item.phase === "upcoming"),
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      endsAt: item.endsAt,
      startsAt: item.startsAt,
      phase: item.phase === "live" ? "live" : "upcoming",
    }));
}
