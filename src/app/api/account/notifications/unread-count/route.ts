import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ensureAuctionEndedNotifications } from "@/lib/auction-ended-notify";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  await ensureAuctionEndedNotifications(session.user.id);

  const unreadCount = await prisma.userNotification.count({
    where: { userId: session.user.id, readAt: null },
  });

  return NextResponse.json({ unreadCount });
}
