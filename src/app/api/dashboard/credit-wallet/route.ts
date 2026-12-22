import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    const [wallet, activation] = await Promise.all([
      prisma.creditWallet.findUnique({
        where: { userId: user.id },
        select: {
          id: true,
          balance: true,
          updatedAt: true,
          transactions: {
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
          },
        },
      }),
      prisma.creditActivation.findUnique({
        where: { userId: user.id },
        select: {
          id: true,
          feeAmount: true,
          activatedAt: true,
        },
      }),
    ]);

    return NextResponse.json({
      wallet: wallet
        ? {
            id: wallet.id,
            balance: wallet.balance.toString(),
            updatedAt: wallet.updatedAt,
            transactions: wallet.transactions.map((transaction) => ({
              ...transaction,
              amount: transaction.amount.toString(),
              balanceBefore: transaction.balanceBefore.toString(),
              balanceAfter: transaction.balanceAfter.toString(),
            })),
          }
        : {
            id: null,
            balance: "0",
            updatedAt: null,
            transactions: [],
          },
      activation: activation
        ? {
            id: activation.id,
            feeAmount: activation.feeAmount.toString(),
            activatedAt: activation.activatedAt,
          }
        : null,
    });
  } catch (error) {
    console.error("Member credit wallet fetch failed:", error);

    return NextResponse.json(
      { error: "Unable to load your credit wallet." },
      { status: 500 },
    );
  }
}
