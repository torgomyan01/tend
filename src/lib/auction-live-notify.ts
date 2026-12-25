import { ensureAuctionEndedNotifications } from "@/lib/auction-ended-notify";
import { ensureAuctionRhythmNotifications } from "@/lib/auction-rhythm-notify";

/** Մրցույթի ավարտի և ընթացքի ծանուցումները՝ մեկ կանչով։ */
export async function ensureUserAuctionNotifications(
  userId: string,
): Promise<void> {
  await ensureAuctionEndedNotifications(userId);
  await ensureAuctionRhythmNotifications(userId);
}
