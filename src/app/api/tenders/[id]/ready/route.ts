import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notifyUserById } from "@/lib/notifications/notify-user";
import { NOTIFICATION_KINDS } from "@/lib/notifications/in-app";
import { ROUTES } from "@/lib/routes";

export const dynamic = "force-dynamic";

/** Կատարողը նշում է, որ աշխատանքը պատրաստ է փակման համար։ */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  const { id: tenderId } = await context.params;
  const tender = await prisma.tender.findUnique({
    where: { id: tenderId },
    select: {
      id: true,
      title: true,
      status: true,
      clientId: true,
      providerReadyAt: true,
      awardedBid: { select: { providerId: true } },
    },
  });

  if (!tender) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  if (tender.status !== "AWARDED" || !tender.awardedBid) {
    return NextResponse.json({ error: "NOT_AWARDED" }, { status: 409 });
  }

  if (tender.awardedBid.providerId !== session.user.id) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  if (!tender.providerReadyAt) {
    await prisma.tender.update({
      where: { id: tenderId },
      data: { providerReadyAt: new Date() },
    });

    try {
      await notifyUserById(tender.clientId, {
        telegramText: `Tend.am\nԿատարողը նշել է, որ աշխատանքը պատրաստ է՝ «${tender.title}»։ Հաստատեք ավարտը մրցույթի էջում։`,
        emailSubject: `Աշխատանքը պատրաստ է՝ ${tender.title}`,
        emailTitle: "Կատարողը նշել է, որ աշխատանքը պատրաստ է",
        inApp: {
          category: "PENDING",
          kind: NOTIFICATION_KINDS.CONTRACT_ACCEPTED,
          title: "Աշխատանքը պատրաստ է",
          body: `Կատարողը նշել է, որ «${tender.title}» աշխատանքը պատրաստ է։ Հաստատեք ավարտը։`,
          href: ROUTES.tenderDetail(tenderId),
          tenderId,
        },
      });
    } catch {
      /* non-blocking */
    }
  }

  return NextResponse.json({ ok: true });
}
