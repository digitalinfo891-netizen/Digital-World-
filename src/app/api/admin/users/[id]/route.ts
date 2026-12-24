import { NextResponse } from "next/server";
import {
  Prisma,
  UserRole,
  UsdtWithdrawalStatus,
  PaymentStatus,
  BinaryTokenType,
  LoanAsset,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
const HISTORY_LIMIT = 50;
const REWARD_POINTS_PER_USDT = 100;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    // Preserve existing administrator authentication.
    const admin = await getCurrentUser();

    if (!admin) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    if (
      admin.role !== UserRole.ADMIN &&
      admin.role !== UserRole.SUPER_ADMIN
    ) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 },
      );
    }

    const { id } = await params;

    if (!id || id.length > 128) {
      return NextResponse.json(
        { error: "Invalid user ID." },
        { status: 400 },
      );
    }

    // Fetch the existing profile first.
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        countryCode: true,
        phoneE164: true,
        postalCode: true,
        role: true,
        emailVerified: true,
        isActive: true,
        canPayWithUsdt: true,
        referralCode: true,
        referredById: true,
        createdAt: true,
        updatedAt: true,
        termsAccepted: true,
        termsAcceptedAt: true,
        termsVersion: true,
        isDemo: true,
        demoCreatedAt: true,
        demoConvertedAt: true,

        referrer: {
          select: {
            id: true,
            name: true,
            referralCode: true,
          },
        },

        referrals: {
          orderBy: { createdAt: "desc" },
          take: 25,
          select: {
            id: true,
            name: true,
            email: true,
            referralCode: true,
            isActive: true,
            createdAt: true,
          },
        },

        entitlement: {
          select: {
            id: true,
            paymentId: true,
            source: true,
            grantedById: true,
            grantedAt: true,
            revokedAt: true,
            reason: true,
          },
        },

        payments: {
          orderBy: { createdAt: "desc" },
          take: HISTORY_LIMIT,
          select: {
            id: true,
            method: true,
            status: true,
            amount: true,
            currency: true,
            network: true,
            transactionRef: true,
            providerReference: true,
            proofUrl: true,
            createdAt: true,
            verifiedAt: true,
          },
        },

        _count: {
          select: {
            payments: true,
            referrals: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "User not found." },
        { status: 404 },
      );
    }

    // Preserve the existing demo-conversion eligibility rule.
    const eligibilityFilter = user.demoConvertedAt
      ? { createdAt: { gte: user.demoConvertedAt } }
      : {};

    const zero = new Prisma.Decimal(0);

    const [
      ledger,
      positiveLedger,
      completedWithdrawals,
      reservedWithdrawals,
      usdtWallet,
      usdtLedgerHistory,
      conversions,
      withdrawals,
      rewardLedger,
      redemptions,
      loanWallets,
      loanTransactions,
      loanRepayments,
      loanDisbursements,
      loanWalletRewardCredits,
      upgradeWallet,
      upgradeTransactions,
      milestoneRewards,
      binaryPlacement,
      walletSettings,
      creditTokenRates,
      spillEntryAggregate,
    ] = await Promise.all([
      // USDT accounting: same calculation as the member balance API.
      prisma.usdtLedger.aggregate({
        where: {
          userId: id,
          ...eligibilityFilter,
        },
        _sum: { amount: true },
      }),

      prisma.usdtLedger.aggregate({
        where: {
          userId: id,
          amount: { gt: zero },
          ...eligibilityFilter,
        },
        _sum: { amount: true },
      }),

      prisma.usdtWithdrawal.aggregate({
        where: {
          userId: id,
          status: UsdtWithdrawalStatus.COMPLETED,
          ...eligibilityFilter,
        },
        _sum: { amount: true },
      }),

      prisma.usdtWithdrawal.aggregate({
        where: {
          userId: id,
          status: {
            in: [
              UsdtWithdrawalStatus.PENDING,
              UsdtWithdrawalStatus.APPROVED,
            ],
          },
          ...eligibilityFilter,
        },
        _sum: { amount: true },
      }),

      prisma.usdtWallet.findUnique({
        where: { userId: id },
        select: {
          id: true,
          network: true,
          address: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      prisma.usdtLedger.findMany({
        where: {
          userId: id,
          ...eligibilityFilter,
        },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          amount: true,
          type: true,
          description: true,
          conversionId: true,
          withdrawalId: true,
          milestoneRewardId: true,
          createdAt: true,
        },
      }),

      // Never expose conversion points or pointsPerUsdt.
      prisma.rewardConversion.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          usdtAmount: true,
          status: true,
          category: true,
          createdAt: true,
        },
      }),

      prisma.usdtWithdrawal.findMany({
        where: {
          userId: id,
          ...eligibilityFilter,
        },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          walletAddress: true,
          network: true,
          amount: true,
          status: true,
          adminNote: true,
          transactionHash: true,
          reviewedAt: true,
          completedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      // Convert reward points to USDT before returning.
      prisma.rewardLedger.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          type: true,
          description: true,
          referredUserId: true,
          paymentId: true,
          referralLevel: true,
          referralComponent: true,
          createdAt: true,
          points: true,
        },
      }),

      // Never expose redemption points.
      prisma.rewardRedemption.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          benefit: true,
          note: true,
          status: true,
          adminNote: true,
          reviewedBy: true,
          reviewedAt: true,
          createdAt: true,
          updatedAt: true,
          points: true,
        },
      }),

      prisma.loanWallet.findMany({
        where: { userId: id },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          asset: true,
          balance: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      prisma.loanTransaction.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          loanId: true,
          walletId: true,
          type: true,
          amount: true,
          walletBalanceBefore: true,
          walletBalanceAfter: true,
          outstandingBefore: true,
          outstandingAfter: true,
          repaymentId: true,
          disbursementId: true,
          reference: true,
          note: true,
          createdAt: true,
        },
      }),

      prisma.loanRepayment.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          loanId: true,
          method: true,
          status: true,
          paymentAmount: true,
          paymentCurrency: true,
          loanAmount: true,
          network: true,
          transactionRef: true,
          proofUrl: true,
          payerReference: true,
          adminNote: true,
          reviewedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      prisma.loanDisbursement.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          loanId: true,
          asset: true,
          amount: true,
          destinationType: true,
          transactionRef: true,
          status: true,
          adminNote: true,
          processedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      prisma.loanWalletRewardCredit.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          walletId: true,
          milestoneRewardId: true,
          amount: true,
          description: true,
          createdAt: true,
        },
      }),

      prisma.upgradeWallet.findUnique({
        where: { userId: id },
        select: {
          id: true,
          balance: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      prisma.upgradeWalletTransaction.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          walletId: true,
          milestoneRewardId: true,
          type: true,
          amount: true,
          balanceBefore: true,
          balanceAfter: true,
          description: true,
          createdAt: true,
        },
      }),

      prisma.milestoneReward.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
        select: {
          id: true,
          milestone: true,
          component: true,
          amount: true,
          triggerPaymentId: true,
          createdAt: true,
        },
      }),

      prisma.binaryPlacement.findUnique({
        where: { userId: id },
        select: {
          id: true,
          parentId: true,
          position: true,
          depth: true,
          createdAt: true,
          parent: {
            select: {
              id: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  referralCode: true,
                  isActive: true,
                },
              },
            },
          },
          children: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              position: true,
              depth: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  referralCode: true,
                  isActive: true,
                },
              },
            },
          },
        },
      }),

      prisma.platformSetting.findMany({
        where: { key: { in: ["LOAN_USDT_INR_RATE"] } },
        select: { key: true, value: true },
      }),

      prisma.binaryTokenRate.findMany({
        where: {
          tokenType: {
            in: [
              BinaryTokenType.SMO,
              BinaryTokenType.SST,
              BinaryTokenType.SMM,
            ],
          },
        },
        select: { tokenType: true, rateInr: true, conversionEnabled: true },
      }),

      prisma.usdtLedger.aggregate({
        where: {
          userId: id,
          type: "MILESTONE_SPILL_ENTRY",
          milestoneRewardId: { not: null },
          ...eligibilityFilter,
        },
        _sum: { amount: true },
      }),
    ]);

    const ledgerBalance = ledger._sum.amount ?? zero;
    const totalCredited = positiveLedger._sum.amount ?? zero;
    const totalWithdrawn =
      completedWithdrawals._sum.amount ?? zero;
    const reservedAmount =
      reservedWithdrawals._sum.amount ?? zero;

    const availableBalance = ledgerBalance.minus(reservedAmount);
    const walletSettingMap = new Map(
      walletSettings.map((setting) => [setting.key, setting.value]),
    );

    const configuredUsdtInrRate = walletSettingMap.get("LOAN_USDT_INR_RATE");
    const usdtInrRate =
      typeof configuredUsdtInrRate === "number" &&
      Number.isFinite(configuredUsdtInrRate) &&
      configuredUsdtInrRate > 0
        ? new Prisma.Decimal(configuredUsdtInrRate)
        : new Prisma.Decimal(100);

    const creditTokenRateMap = new Map(
      creditTokenRates.map((rate) => [rate.tokenType, rate]),
    );

    const creditUnvaluedAssets: string[] = [];
    let creditUsdtBalance = new Prisma.Decimal(0);

    for (const wallet of loanWallets) {
      const balance = new Prisma.Decimal(wallet.balance);

      if (wallet.asset === LoanAsset.INR) {
        creditUsdtBalance = creditUsdtBalance.plus(
          balance.dividedBy(usdtInrRate),
        );
        continue;
      }

      if (wallet.asset === LoanAsset.USDT) {
        creditUsdtBalance = creditUsdtBalance.plus(balance);
        continue;
      }

      const tokenRate = creditTokenRateMap.get(
        wallet.asset as BinaryTokenType,
      );

      if (
        tokenRate &&
        tokenRate.conversionEnabled &&
        tokenRate.rateInr !== null &&
        tokenRate.rateInr.greaterThan(0)
      ) {
        creditUsdtBalance = creditUsdtBalance.plus(
          balance.mul(tokenRate.rateInr).dividedBy(usdtInrRate),
        );
      } else {
        creditUnvaluedAssets.push(wallet.asset);
      }
    }

    const rewardWalletBalance = availableBalance;
    const upgradeWalletBalance = upgradeWallet?.balance ?? zero;
    const spillEntryBalance = spillEntryAggregate._sum.amount ?? zero;

    const totalWalletBalance = rewardWalletBalance
      .plus(upgradeWalletBalance)
      .plus(spillEntryBalance)
      .plus(creditUsdtBalance);

    // Explicitly remove internal points from the returned objects.
    const safeRewardLedger = rewardLedger.map((item) => {
      const { points, ...rest } = item;

      return {
        ...rest,
        usdtEquivalent: new Prisma.Decimal(points)
          .dividedBy(REWARD_POINTS_PER_USDT)
          .toFixed(2),
      };
    });

    const safeRedemptions = redemptions.map((item) => {
      const { points, ...rest } = item;

      return {
        ...rest,
        usdtEquivalent: new Prisma.Decimal(points)
          .dividedBy(REWARD_POINTS_PER_USDT)
          .toFixed(2),
      };
    });

    const confirmedPaymentsCount = await prisma.payment.count({
      where: {
        userId: id,
        status: PaymentStatus.CONFIRMED,
      },
    });

    const profile = {
      ...user,
      walletSummary: {
        reward: rewardWalletBalance.toFixed(8),
        tour: null,
        upgrade: upgradeWalletBalance.toFixed(8),
        aiCommunity: null,
        spillEntry: spillEntryBalance.toFixed(8),
        credit: creditUsdtBalance.toFixed(8),
        creditUnvaluedAssets,
        total: totalWalletBalance.toFixed(8),
      },
      usdt: {
        network: "BEP20",
        wallet: usdtWallet,
        balance: {
          totalCredited: totalCredited.toFixed(8),
          totalWithdrawn: totalWithdrawn.toFixed(8),
          pendingAndApprovedWithdrawals:
            reservedAmount.toFixed(8),
          ledgerBalance: ledgerBalance.toFixed(8),
          availableBalance: availableBalance.toFixed(8),
        },
        ledger: usdtLedgerHistory.map((item) => ({
          ...item,
          amount: item.amount.toFixed(8),
        })),
        conversions: conversions.map((item) => ({
          ...item,
          usdtAmount: item.usdtAmount.toFixed(8),
        })),
        withdrawals: withdrawals.map((item) => ({
          ...item,
          amount: item.amount.toFixed(8),
        })),
      },

      rewards: {
        ledger: safeRewardLedger,
        redemptions: safeRedemptions,
      },

      loans: {
        wallets: loanWallets.map((item) => ({
          ...item,
          balance: item.balance.toFixed(8),
        })),
        transactions: loanTransactions.map((item) => ({
          ...item,
          amount: item.amount.toFixed(8),
          walletBalanceBefore:
            item.walletBalanceBefore?.toFixed(8) ?? null,
          walletBalanceAfter:
            item.walletBalanceAfter?.toFixed(8) ?? null,
          outstandingBefore: item.outstandingBefore.toFixed(8),
          outstandingAfter: item.outstandingAfter.toFixed(8),
        })),
        repayments: loanRepayments.map((item) => ({
          ...item,
          paymentAmount: item.paymentAmount.toFixed(8),
          loanAmount: item.loanAmount.toFixed(8),
        })),
        disbursements: loanDisbursements.map((item) => ({
          ...item,
          amount: item.amount.toFixed(8),
        })),
        rewardCredits: loanWalletRewardCredits.map((item) => ({
          ...item,
          amount: item.amount.toFixed(8),
        })),
      },

      upgrade: {
        wallet: upgradeWallet
          ? {
              ...upgradeWallet,
              balance: upgradeWallet.balance.toFixed(8),
            }
          : null,
        transactions: upgradeTransactions.map((item) => ({
          ...item,
          amount: item.amount.toFixed(8),
          balanceBefore: item.balanceBefore.toFixed(8),
          balanceAfter: item.balanceAfter.toFixed(8),
        })),
      },

      milestones: milestoneRewards.map((item) => ({
        ...item,
        amount: item.amount.toFixed(8),
      })),

      confirmedPaymentsCount,
      binary: binaryPlacement,
    };

    return NextResponse.json({ user: profile });
  } catch (error) {
    console.error("Admin user profile GET error:", error);

    return NextResponse.json(
      { error: "Unable to load user profile." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getCurrentUser();
    if (!admin) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    if (admin.role !== UserRole.ADMIN && admin.role !== UserRole.SUPER_ADMIN) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const { id } = await params;
    if (!id || id.length > 128) return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
    const body = await request.json();
    if (!body || typeof body !== "object" || typeof body.canPayWithUsdt !== "boolean") return NextResponse.json({ error: "canPayWithUsdt must be a Boolean." }, { status: 400 });
    const result = await prisma.user.updateMany({ where: { id }, data: { canPayWithUsdt: body.canPayWithUsdt } });
    if (result.count === 0) return NextResponse.json({ error: "User not found." }, { status: 404 });
    return NextResponse.json({ success: true, canPayWithUsdt: body.canPayWithUsdt });
  } catch (error) {
    console.error("Admin user USDT permission update error:", error);
    return NextResponse.json({ error: "Unable to update USDT payment permission." }, { status: 500 });
  }
}
