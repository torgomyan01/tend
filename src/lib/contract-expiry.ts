import { prisma } from "@/lib/prisma";
import { archiveTenderConversationByContractId } from "@/lib/tender-conversation";
import { notifyContractCancelled } from "@/lib/tender-contract-notify";
import { ROUTES } from "@/lib/routes";

export async function expireOverdueTenderContracts(tenderId?: string) {
  const now = new Date();
  const overdue = await prisma.tenderContract.findMany({
    where: {
      status: { in: ["PENDING_CLIENT", "PENDING_PROVIDER"] },
      expiresAt: { lte: now },
      ...(tenderId ? { tenderId } : {}),
    },
    select: {
      id: true,
      tenderId: true,
      tender: { select: { title: true, clientId: true } },
      bid: { select: { providerId: true } },
    },
    take: 40,
  });

  for (const contract of overdue) {
    const updated = await prisma.tenderContract.updateMany({
      where: {
        id: contract.id,
        status: { in: ["PENDING_CLIENT", "PENDING_PROVIDER"] },
      },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
      },
    });
    if (updated.count === 0) {
      continue;
    }

    try {
      await archiveTenderConversationByContractId(contract.id);
    } catch {
      /* non-blocking */
    }

    try {
      await notifyContractCancelled({
        recipientUserId: contract.tender.clientId,
        tenderTitle: contract.tender.title,
        tenderId: contract.tenderId,
        byPatron: false,
        expired: true,
        href: ROUTES.tenderDetail(contract.tenderId),
      });
      await notifyContractCancelled({
        recipientUserId: contract.bid.providerId,
        tenderTitle: contract.tender.title,
        tenderId: contract.tenderId,
        byPatron: false,
        expired: true,
        href: ROUTES.tenderDetail(contract.tenderId),
      });
    } catch {
      /* non-blocking */
    }
  }

  return overdue.length;
}
