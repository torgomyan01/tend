import { formatAmd } from "@/lib/format";

export type LiveActivityRole = "owner" | "provider";
export type LiveActivityPhase = "upcoming" | "live" | "awaiting_choice";

export type LiveActivityItem = {
  id: string;
  title: string;
  role: LiveActivityRole;
  phase: LiveActivityPhase;
  startsAt: string | null;
  endsAt: string | null;
  href: string;
  participantCount: number;
  lowestPrice: number | null;
  myPrice: number | null;
};

function participantLabel(count: number): string {
  if (count <= 0) return "Դեռ մասնակից չկա";
  if (count === 1) return "1 մասնակից";
  return `${count} մասնակից`;
}

export function liveActivityRoleLabel(role: LiveActivityRole): string {
  return role === "owner" ? "Ձեր մրցույթը" : "Դուք մասնակից եք";
}

export function liveActivityHint(item: LiveActivityItem): string {
  if (item.role === "owner") {
    if (item.phase === "upcoming") {
      return `Սպասում է մեկնարկին · ${participantLabel(item.participantCount)}`;
    }
    if (item.phase === "live") {
      const lowest =
        item.lowestPrice != null
          ? `նվազագույն ${formatAmd(item.lowestPrice)}`
          : "դեռ գին չկա";
      return `${participantLabel(item.participantCount)} · ${lowest}`;
    }
    if (item.lowestPrice != null) {
      return `Ընտրեք կատարողին · նվազագույն ${formatAmd(item.lowestPrice)}`;
    }
    return "Մրցույթն ավարտվել է · ընտրեք կատարողին";
  }

  if (item.phase === "upcoming") {
    return "Դուք հերթագրված եք · շուտով կսկսվի";
  }
  if (item.phase === "live") {
    const mine =
      item.myPrice != null
        ? `Ձեր գինը ${formatAmd(item.myPrice)}`
        : "Մրցույթն ընթացքի մեջ է";
    const lowest =
      item.lowestPrice != null
        ? `նվազագույն ${formatAmd(item.lowestPrice)}`
        : null;
    return lowest ? `${mine} · ${lowest}` : mine;
  }
  return "Մրցույթն ավարտվել է · սպասում եք արդյունքին";
}

export function liveActivityCta(item: LiveActivityItem): string {
  if (item.role === "owner") {
    if (item.phase === "awaiting_choice") return "Ընտրել կատարողին";
    if (item.phase === "live") return "Դիտել ընթացքը";
    return "Բացել մրցույթը";
  }
  if (item.phase === "awaiting_choice") return "Դիտել արդյունքը";
  if (item.phase === "live") return "Մտնել սենյակ";
  return "Բացել սպասման սենյակը";
}

export function liveActivityCountdownTarget(
  item: LiveActivityItem,
): string | null {
  if (item.phase === "upcoming") return item.startsAt;
  if (item.phase === "live") return item.endsAt;
  return null;
}

export function liveActivityCountdownPrefix(item: LiveActivityItem): string {
  if (item.phase === "upcoming") return "Մեկնարկին";
  if (item.phase === "live") return "Մնացել է";
  return "Ավարտված";
}
