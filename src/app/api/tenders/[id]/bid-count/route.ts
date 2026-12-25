import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const session = await getServerSession(authOptions);

  const tender = await prisma.tender.findUnique({
    where: { id },
    select: { id: true, status: true, clientId: true },
  });

  if (!tender) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const viewerId = session?.user?.id ?? null;
  const isOwner = viewerId === tender.clientId;
  const viewerBid = viewerId
    ? await prisma.bid.findUnique({
        where: {
          tenderId_providerId: { tenderId: id, providerId: viewerId },
        },
        select: { id: true },
      })
    : null;

  if (tender.status !== "ACTIVE" && !isOwner && !viewerBid) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const count = await prisma.bid.count({
    where: {
      tenderId: id,
      status: { notIn: ["REJECTED", "WITHDRAWN"] },
    },
  });

  return NextResponse.json({ count });
}
