import { LiveActivityCards } from "@/components/live-activity-cards";
import { ensureUserAuctionNotifications } from "@/lib/auction-live-notify";
import { findLiveActivityForUser } from "@/lib/live-activity";

type Props = {
  userId: string;
  heading: string;
  description: string;
};

export async function LiveActivityPanel({
  userId,
  heading,
  description,
}: Props) {
  await ensureUserAuctionNotifications(userId);
  const items = await findLiveActivityForUser(userId);
  if (items.length === 0) return null;
  return (
    <LiveActivityCards
      items={items}
      heading={heading}
      description={description}
      generatedAt={Date.now()}
    />
  );
}
