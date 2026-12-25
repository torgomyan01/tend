import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { findLiveActivityForUser } from "@/lib/live-activity";

export const dynamic = "force-dynamic";

/** Օգտատիրոջ ընթացիկ մրցույթներ՝ գլոբալ կենդանի գոտու համար */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  const tenders = await findLiveActivityForUser(session.user.id);
  return NextResponse.json({ tenders });
}
