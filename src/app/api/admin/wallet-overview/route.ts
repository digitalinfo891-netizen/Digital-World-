import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ZERO = new Prisma.Decimal(0);
const dec = (value: Prisma.Decimal | null | undefined) => value ?? ZERO;
const fmt = (value: Prisma.Decimal | number) => new Prisma.Decimal(value).toFixed(8);

function jsonNumber(value: Prisma.JsonValue | null | undefined, fallback: number) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  if (typeof value === "string" && Number.isFinite(Number(value)) && Number(value) > 0) return Number(value);
  return fallback;
}

export async function GET() {
  try {
    const admin = await getCurrentUser();
    if (!admin) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    if (admin.role !== UserRole.ADMIN && admin.role !== UserRole.SUPER_ADMIN) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    // Apply the same per-user demo conversion cutoff as the individual admin wallet.
    const users = await prisma.user.findMany({
      select: { id: true, demoConvertedAt: true },
    });
    const eligibilityRules: Prisma.UsdtLedgerWhereInput[] = users.map((user) =>
      user.demoConvertedAt
        ? { userId: user.id, createdAt: { gte: user.demoConvertedAt } }
        : { userId: user.id }
    );
    const eligibleLedgerWhere: Prisma.UsdtLedgerWhereInput = {
      OR: eligibilityRules.length ? eligibilityRules : [{ userId: { in: [] } }],
    };
    const withdrawalEligibilityRules: Prisma.UsdtWithdrawalWhereInput[] = users.map((user) => ({
      userId: user.id,
      ...(user.demoConvertedAt ? { createdAt: { gte: user.demoConvertedAt } } : {}),
    }));
    const eligibleWithdrawalWhere: Prisma.UsdtWithdrawalWhereInput = {
      OR: withdrawalEligibilityRules.length ? withdrawalEligibilityRules : [{ userId: { in: [] } }],
    };

    const [credit, positiveCredit, negativeCredit, usdtLedger, reservedWithdrawals,
      spill, upgrade, loanWallets, pendingDisbursements, pendingRepayments,
      activationCount, activationFees, setting, tokenRates] = await Promise.all([
      prisma.creditWallet.aggregate({ _sum: { balance: true } }),
      prisma.creditTransaction.aggregate({ where: { amount: { gt: 0 } }, _sum: { amount: true } }),
      prisma.creditTransaction.aggregate({ where: { amount: { lt: 0 } }, _sum: { amount: true } }),
      prisma.usdtLedger.aggregate({
        where: eligibleLedgerWhere,
        _sum: { amount: true },
      }),
      prisma.usdtWithdrawal.aggregate({
        where: {
          ...eligibleWithdrawalWhere,
          status: { in: ["PENDING", "APPROVED"] },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.usdtLedger.aggregate({
        where: {
          ...eligibleLedgerWhere,
          type: "MILESTONE_SPILL_ENTRY",
          milestoneRewardId: { not: null },
        },
        _sum: { amount: true },
      }),
      prisma.upgradeWallet.aggregate({ _sum: { balance: true } }),
      prisma.loanWallet.findMany({ select: { asset: true, balance: true } }),
      prisma.loanDisbursement.findMany({
        where: { status: { in: ["PENDING", "PROCESSING"] } },
        select: { asset: true, amount: true, status: true },
      }),
      prisma.loanRepayment.findMany({
        where: { status: { in: ["PENDING", "UNDER_REVIEW"] } },
        select: { paymentCurrency: true, paymentAmount: true, status: true },
      }),
      prisma.creditActivation.count(),
      prisma.creditActivation.groupBy({
        by: ["currency"],
        _sum: { feeAmount: true },
      }),
      prisma.platformSetting.findUnique({
        where: { key: "LOAN_USDT_INR_RATE" },
        select: { value: true },
      }),
      prisma.binaryTokenRate.findMany({
        where: { conversionEnabled: true, tokenType: { in: ["SMO", "SST", "SMM"] } },
        select: { tokenType: true, rateInr: true },
      }),
    ]);

    const usdtInrRate = jsonNumber(setting?.value, 100);
    const rates = new Map(tokenRates.map((item) => [item.tokenType, item.rateInr]));
    const toUsdt = (asset: string, amount: Prisma.Decimal) => {
      if (asset === "USDT") return amount;
      if (asset === "INR") return amount.div(usdtInrRate);
      const rate = rates.get(asset as "SMO" | "SST" | "SMM");
      return rate ? amount.mul(rate).div(usdtInrRate) : null;
    };

    let loanUsdt = ZERO;
    const unvaluedAssets: Record<string, string> = {};
    for (const wallet of loanWallets) {
      const converted = toUsdt(wallet.asset, wallet.balance);
      if (converted !== null) loanUsdt = loanUsdt.add(converted);
      else unvaluedAssets[wallet.asset] = fmt(
        (unvaluedAssets[wallet.asset] ? new Prisma.Decimal(unvaluedAssets[wallet.asset]) : ZERO).add(wallet.balance)
      );
    }

    let pendingLoanUsdt = ZERO;
    const pendingLoanByAsset: Record<string, string> = {};
    for (const item of pendingDisbursements) {
      const converted = toUsdt(item.asset, item.amount);
      if (converted !== null) pendingLoanUsdt = pendingLoanUsdt.add(converted);
      else pendingLoanByAsset[item.asset] = fmt(
        (pendingLoanByAsset[item.asset] ? new Prisma.Decimal(pendingLoanByAsset[item.asset]) : ZERO).add(item.amount)
      );
    }

    // The member wallet calculation includes spill entries in the USDT ledger.
    // Separate them here so Reward and Spill Entry are not counted twice.
    const spillBalance = dec(spill._sum.amount);
    const rewardLedgerBalance = dec(usdtLedger._sum.amount).sub(spillBalance);
    const withdrawalReserved = dec(reservedWithdrawals._sum.amount);
    const rewardAvailable = rewardLedgerBalance.sub(withdrawalReserved);

    const repaymentPending: Record<string, string> = {};
    for (const item of pendingRepayments) {
      const currency = item.paymentCurrency || "UNKNOWN";
      repaymentPending[currency] = fmt(
        (repaymentPending[currency] ? new Prisma.Decimal(repaymentPending[currency]) : ZERO).add(item.paymentAmount)
      );
    }

    return NextResponse.json({
      updatedAt: new Date().toISOString(),
      credit: {
        balanceInr: fmt(dec(credit._sum.balance)),
        creditedInr: fmt(dec(positiveCredit._sum.amount)),
        debitedInr: fmt(dec(negativeCredit._sum.amount).abs()),
        loanUsdtEquivalent: fmt(loanUsdt),
        pendingLoanUsdtEquivalent: fmt(pendingLoanUsdt),
        pendingLoanCount: pendingDisbursements.length,
        pendingRepayments: repaymentPending,
        unvaluedAssets,
        pendingUnvaluedAssets: pendingLoanByAsset,
      },
      reward: {
        grossUsdt: fmt(rewardLedgerBalance),
        reservedUsdt: fmt(withdrawalReserved),
        availableUsdt: fmt(rewardAvailable),
        pendingWithdrawals: reservedWithdrawals._count._all,
      },
      upgrade: { balance: fmt(dec(upgrade._sum.balance)) },
      spillEntry: { balanceUsdt: fmt(spillBalance) },
      tour: { configured: false, balance: null },
      activation: {
        count: activationCount,
        feesByCurrency: activationFees.map((item) => ({
          currency: item.currency,
          amount: fmt(dec(item._sum.feeAmount)),
        })),
        note: "Activation fees are already recorded as Credit Wallet debits; do not add them again.",
      },
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Admin wallet overview failed:", error);
    return NextResponse.json({ error: "Unable to load wallet overview." }, { status: 500 });
  }
}
