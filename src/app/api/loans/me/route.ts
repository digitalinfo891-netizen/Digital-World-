
import { connection, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    const [loans, wallets, transactions] = await Promise.all([
      prisma.loan.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        include: {
          repayments: {
            orderBy: { createdAt: "desc" },
            take: 50,
            select: {
              id: true,
              method: true,
              status: true,
              paymentAmount: true,
              paymentCurrency: true,
              loanAmount: true,
              usdtInrRateSnapshot: true,
              assetInrRateSnapshot: true,
              network: true,
              transactionRef: true,
              proofUrl: true,
              adminNote: true,
              reviewedAt: true,
              createdAt: true,
            },
          },
        },
      }),

      prisma.loanWallet.findMany({
        where: { userId: user.id },
        orderBy: { asset: "asc" },
        select: {
          id: true,
          asset: true,
          balance: true,
          updatedAt: true,
        },
      }),

      prisma.loanTransaction.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          loanId: true,
          type: true,
          amount: true,
          walletBalanceBefore: true,
          walletBalanceAfter: true,
          outstandingBefore: true,
          outstandingAfter: true,
          reference: true,
          note: true,
          createdAt: true,
        },
      }),
    ]);

    const formattedLoans = loans.map((loan) => ({
      id: loan.id,
      asset: loan.asset,
      principal: loan.principal.toString(),
      outstanding: loan.outstanding.toString(),
      status: loan.status,
      notes: loan.notes,
      createdAt: loan.createdAt,
      updatedAt: loan.updatedAt,
      repayments: loan.repayments.map((repayment) => ({
        ...repayment,
        paymentAmount: repayment.paymentAmount.toString(),
        loanAmount: repayment.loanAmount.toString(),
        usdtInrRateSnapshot:
          repayment.usdtInrRateSnapshot?.toString() ?? null,
        assetInrRateSnapshot:
          repayment.assetInrRateSnapshot?.toString() ?? null,
      })),
    }));

    const formattedWallets = wallets.map((wallet) => ({
      ...wallet,
      balance: wallet.balance.toString(),
    }));

    const formattedTransactions = transactions.map((transaction) => ({
      ...transaction,
      amount: transaction.amount.toString(),
      walletBalanceBefore:
        transaction.walletBalanceBefore?.toString() ?? null,
      walletBalanceAfter:
        transaction.walletBalanceAfter?.toString() ?? null,
      outstandingBefore: transaction.outstandingBefore.toString(),
      outstandingAfter: transaction.outstandingAfter.toString(),
    }));

    const outstandingTotals: Record<string, Prisma.Decimal> = {};

    for (const loan of loans) {
      outstandingTotals[loan.asset] = (
        outstandingTotals[loan.asset] ?? new Prisma.Decimal(0)
      ).add(loan.outstanding);
    }

    const outstandingByAsset = Object.fromEntries(
      Object.entries(outstandingTotals).map(([asset, amount]) => [
        asset,
        amount.toString(),
      ])
    );

    return NextResponse.json({
      member: {
        id: user.id,
        name: user.name,
      },
      summary: {
        totalLoans: loans.length,
        activeLoans: loans.filter((loan) => loan.status === "ACTIVE").length,
        closedLoans: loans.filter((loan) => loan.status === "CLOSED").length,
        outstandingByAsset,
      },
      wallets: formattedWallets,
      loans: formattedLoans,
      transactions: formattedTransactions,
    });
  } catch (error) {
    console.error("Member loan overview failed:", error);

    return NextResponse.json(
      { error: "Unable to load your loan information." },
      { status: 500 }
    );
  }
}
