import { connection, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const wallet = await tx.upgradeWallet.findUnique({
        where: { userId: user.id },
        select: { balance: true, createdAt: true, updatedAt: true },
      });
      const transactions = await tx.upgradeWalletTransaction.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          type: true,
          amount: true,
          balanceBefore: true,
          balanceAfter: true,
          description: true,
          createdAt: true,
        },
      });

      const zero = new Prisma.Decimal(0);
      return {
        asset: "USDT",
        balance: (wallet?.balance ?? zero).toFixed(8),
        transactions: transactions.map((item) => ({
          ...item,
          amount: item.amount.toFixed(8),
          balanceBefore: item.balanceBefore.toFixed(8),
          balanceAfter: item.balanceAfter.toFixed(8),
        })),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Upgrade wallet retrieval failed:", error);
    return NextResponse.json({ error: "Unable to retrieve Upgrade Wallet." }, { status: 500 });
  }
}