import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrCreateSupportConversation } from "@/lib/support-chat";

export const dynamic = "force-dynamic";

export async function PATCH() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
  if (!user) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  const conversation = await getOrCreateSupportConversation(user.id);
  await prisma.supportConversation.update({
    where: { id: conversation.id },
    data: { userLastReadAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
