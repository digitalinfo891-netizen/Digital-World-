import {
  Prisma,
  RewardConversionCategory,
  RewardLedgerType,
  RewardRedemptionStatus,
  UserRole,
} from "@prisma/client";
import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

export const POINTS_PER_USDT = 100;

export const CATEGORY_ORDER = [
  RewardConversionCategory.LEGACY,
  RewardConversionCategory.BASE,
  RewardConversionCategory.PAID_BONUS,
] as const;

export type Category = (typeof CATEGORY_ORDER)[number];

export type CategoryTotals = Record<Category, number>;

export type BulkPreviewAccount = {
  userId: string;
  name: string;
  username: string | null;
  role: UserRole;
  legacyPoints: number;
  basePoints: number;
  paidBonusPoints: number;
  totalPoints: number;
  usdtAmount: string;
};

type DbClient = PrismaClient | Prisma.TransactionClient;

type UserRow = {
  id: string;
  name: string;
  username: string | null;
  role: UserRole;
  demoConvertedAt: Date | null;
};

function emptyCategories(): CategoryTotals {
  return { LEGACY: 0, BASE: 0, PAID_BONUS: 0 };
}

function allocate(
  balances: CategoryTotals,
  points: number,
  order: readonly Category[],
) {
  let remaining = Math.max(0, points);
  const deductions = emptyCategories();

  for (const category of order) {
    const deduction = Math.min(
      Math.max(0, balances[category]),
      remaining,
    );

    balances[category] -= deduction;
    deductions[category] += deduction;
    remaining -= deduction;

    if (remaining <= 0) break;
  }

  return { remaining, deductions };
}

function sumCategories(values: CategoryTotals[]) {
  const result = emptyCategories();

  for (const value of values) {
    for (const category of CATEGORY_ORDER) {
      result[category] += value[category];
    }
  }

  return result;
}

function digestSnapshot(accounts: BulkPreviewAccount[], reconciliation: unknown) {
  return createHash("sha256")
    .update(JSON.stringify({ accounts, reconciliation }))
    .digest("hex");
}

export async function buildBulkRewardConversionSnapshot(
  db: DbClient,
) {
  const users: UserRow[] = await db.user.findMany({
    where: { isDemo: false },
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      demoConvertedAt: true,
    },
    orderBy: { id: "asc" },
  });

  const roleCounts = {
    LEARNER: 0,
    ADMIN: 0,
    SUPER_ADMIN: 0,
  };

  for (const user of users) {
    roleCounts[user.role]++;
  }

  const emptyReconciliation = {
    consideredAccounts: 0,
    eligibleAccounts: 0,
    accountsByRole: roleCounts,
    grossReferralPoints: emptyCategories(),
    previousConversions: {
      totalPoints: 0,
      categorized: emptyCategories(),
      uncategorizedPoints: 0,
      count: 0,
      uncategorizedDeductionByCategory: emptyCategories(),
    },
    pendingReservations: {
      totalPoints: 0,
      count: 0,
      deductionsByCategory: emptyCategories(),
    },
    ledger: {
      totalBalancePoints: 0,
      pendingPoints: 0,
      availablePoints: 0,
    },
    walletCaps: {
      accountCount: 0,
      pointsRemoved: 0,
    },
    warnings: [] as string[],
  };

  if (users.length === 0) {
    const accounts: BulkPreviewAccount[] = [];
    const totals = {
      accountCount: 0,
      legacyPoints: 0,
      basePoints: 0,
      paidBonusPoints: 0,
      totalPoints: 0,
      totalUsdt: "0.00000000",
    };

    return {
      accounts,
      totals,
      reconciliation: emptyReconciliation,
      snapshotHash: digestSnapshot(accounts, emptyReconciliation),
    };
  }

  const userIds = users.map((user) => user.id);

  const [ledgerRows, pendingRows, conversions] = await Promise.all([
    db.rewardLedger.findMany({
      where: {
        userId: { in: userIds },
        type: {
          in: [
            RewardLedgerType.REFERRAL_BONUS,
            RewardLedgerType.ADMIN_ADJUSTMENT,
            RewardLedgerType.REDEMPTION,
            RewardLedgerType.POINTS_TO_USDT,
          ],
        },
      },
      select: {
        userId: true,
        points: true,
        type: true,
        referralLevel: true,
        referralComponent: true,
        createdAt: true,
      },
    }),

    db.rewardRedemption.findMany({
      where: {
        userId: { in: userIds },
        status: RewardRedemptionStatus.PENDING,
      },
      select: {
        userId: true,
        points: true,
        createdAt: true,
      },
    }),

    db.rewardConversion.findMany({
      where: {
        userId: { in: userIds },
        status: "COMPLETED",
      },
      select: {
        userId: true,
        points: true,
        category: true,
        createdAt: true,
      },
    }),
  ]);

  const accounts: BulkPreviewAccount[] = [];

  const grossByCategory: CategoryTotals[] = [];
  const convertedByCategory: CategoryTotals[] = [];
  const pendingDeductionsByCategory: CategoryTotals[] = [];
  const uncategorizedDeductionsByCategory = emptyCategories();

  let grossUncategorizedConversions = 0;
  let previousConversionPoints = 0;
  let previousConversionCount = 0;
  let pendingReservationPoints = 0;
  let pendingReservationCount = 0;
  let totalLedgerBalance = 0;
  let totalPendingForLedger = 0;
  let totalWalletAvailable = 0;
  let cappedAccountCount = 0;
  let cappedPoints = 0;
  let negativeBalanceAccountCount = 0;
  let overReservedAccountCount = 0;
  let eligibleAccountCount = 0;

  const warnings: string[] = [];

  for (const user of users) {
    const isEligibleDate = (date: Date) =>
      !user.demoConvertedAt ||
      date.getTime() >= user.demoConvertedAt.getTime();

    const ledger = ledgerRows.filter(
      (row) =>
        row.userId === user.id &&
        isEligibleDate(row.createdAt),
    );

    const pending = pendingRows.filter(
      (row) =>
        row.userId === user.id &&
        isEligibleDate(row.createdAt),
    );

    const previousConversions = conversions.filter(
      (row) =>
        row.userId === user.id &&
        isEligibleDate(row.createdAt),
    );

    const balances = emptyCategories();
    const categorizedConversions = emptyCategories();

    for (const row of ledger) {
      if (
        (row.type !== RewardLedgerType.REFERRAL_BONUS &&
          row.type !== RewardLedgerType.ADMIN_ADJUSTMENT) ||
        row.points <= 0
      ) {
        continue;
      }

      if (row.type === RewardLedgerType.ADMIN_ADJUSTMENT) {
        balances.LEGACY += row.points;
      } else if (
        row.referralComponent === null ||
        row.referralLevel === null
      ) {
        balances.LEGACY += row.points;
      } else if (row.referralComponent === "BASE") {
        balances.BASE += row.points;
      } else if (row.referralComponent === "PAID_BONUS") {
        balances.PAID_BONUS += row.points;
      }
    }

    grossByCategory.push({ ...balances });

    let uncategorizedPoints = 0;

    for (const conversion of previousConversions) {
      previousConversionPoints += conversion.points;
      previousConversionCount++;

      if (conversion.category === "LEGACY") {
        balances.LEGACY -= conversion.points;
        categorizedConversions.LEGACY += conversion.points;
      } else if (conversion.category === "BASE") {
        balances.BASE -= conversion.points;
        categorizedConversions.BASE += conversion.points;
      } else if (conversion.category === "PAID_BONUS") {
        balances.PAID_BONUS -= conversion.points;
        categorizedConversions.PAID_BONUS += conversion.points;
      } else {
        uncategorizedPoints += conversion.points;
        grossUncategorizedConversions += conversion.points;
      }
    }

    for (const category of CATEGORY_ORDER) {
      balances[category] = Math.max(0, balances[category]);
    }

    const uncategorizedAllocation = allocate(
      balances,
      uncategorizedPoints,
      CATEGORY_ORDER,
    );

    for (const category of CATEGORY_ORDER) {
      uncategorizedDeductionsByCategory[category] +=
        uncategorizedAllocation.deductions[category];
    }

    convertedByCategory.push(categorizedConversions);

    const pendingPoints = pending.reduce(
      (sum, row) => sum + row.points,
      0,
    );

    pendingReservationPoints += pendingPoints;
    pendingReservationCount += pending.length;

    const pendingAllocation = allocate(
      balances,
      pendingPoints,
      [
        RewardConversionCategory.PAID_BONUS,
        RewardConversionCategory.BASE,
        RewardConversionCategory.LEGACY,
      ],
    );

    pendingDeductionsByCategory.push(
      pendingAllocation.deductions,
    );

    const ledgerBalance = ledger.reduce(
      (sum, row) => sum + row.points,
      0,
    );

    const rawAvailable = ledgerBalance - pendingPoints;
    const walletAvailable = Math.max(0, rawAvailable);

    totalLedgerBalance += ledgerBalance;
    totalPendingForLedger += pendingPoints;
    totalWalletAvailable += walletAvailable;

    if (ledgerBalance < 0) negativeBalanceAccountCount++;
    if (rawAvailable < 0) overReservedAccountCount++;

    const beforeCap =
      balances.LEGACY +
      balances.BASE +
      balances.PAID_BONUS;

    let remainingWalletPoints = walletAvailable;

    for (const category of CATEGORY_ORDER) {
      const allowed = Math.min(
        Math.max(0, balances[category]),
        remainingWalletPoints,
      );

      balances[category] = allowed;
      remainingWalletPoints -= allowed;
    }

    const afterCap =
      balances.LEGACY +
      balances.BASE +
      balances.PAID_BONUS;

    const removedByCap = Math.max(0, beforeCap - afterCap);

    if (removedByCap > 0) {
      cappedAccountCount++;
      cappedPoints += removedByCap;
    }

    const legacyPoints = balances.LEGACY;
    const basePoints = balances.BASE;
    const paidBonusPoints = balances.PAID_BONUS;

    const totalPoints =
      legacyPoints + basePoints + paidBonusPoints;

    if (totalPoints <= 0) continue;

    eligibleAccountCount++;

    const usdtAmount = new Prisma.Decimal(totalPoints)
      .div(POINTS_PER_USDT)
      .toFixed(8);

    accounts.push({
      userId: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      legacyPoints,
      basePoints,
      paidBonusPoints,
      totalPoints,
      usdtAmount,
    });
  }

  accounts.sort((a, b) => a.userId.localeCompare(b.userId));

  const totals = accounts.reduce(
    (result, account) => {
      result.legacyPoints += account.legacyPoints;
      result.basePoints += account.basePoints;
      result.paidBonusPoints += account.paidBonusPoints;
      result.totalPoints += account.totalPoints;
      return result;
    },
    {
      accountCount: accounts.length,
      legacyPoints: 0,
      basePoints: 0,
      paidBonusPoints: 0,
      totalPoints: 0,
    },
  );

  const totalUsdt = new Prisma.Decimal(totals.totalPoints)
    .div(POINTS_PER_USDT)
    .toFixed(8);

  const grossReferralPoints = sumCategories(grossByCategory);
  const previousCategorizedByCategory =
    sumCategories(convertedByCategory);
  const pendingDeductions = sumCategories(
    pendingDeductionsByCategory,
  );

  if (negativeBalanceAccountCount > 0) {
    warnings.push(
      `${negativeBalanceAccountCount} account(s) have a negative Reward Wallet ledger balance.`,
    );
  }

  if (overReservedAccountCount > 0) {
    warnings.push(
      `${overReservedAccountCount} account(s) have pending reservations greater than their ledger balance.`,
    );
  }

  if (cappedAccountCount > 0) {
    warnings.push(
      `${cappedAccountCount} account(s) had category balances capped to their actual wallet availability; ${cappedPoints} points were excluded.`,
    );
  }

  const reconciliation = {
    consideredAccounts: users.length,
    eligibleAccounts: eligibleAccountCount,
    accountsByRole: roleCounts,
    grossReferralPoints,
    previousConversions: {
      count: previousConversionCount,
      totalPoints: previousConversionPoints,
      categorized: previousCategorizedByCategory,
      uncategorizedPoints: grossUncategorizedConversions,
      uncategorizedDeductionByCategory:
        uncategorizedDeductionsByCategory,
    },
    pendingReservations: {
      count: pendingReservationCount,
      totalPoints: pendingReservationPoints,
      deductionsByCategory: pendingDeductions,
    },
    ledger: {
      totalBalancePoints: totalLedgerBalance,
      pendingPoints: totalPendingForLedger,
      availablePoints: totalWalletAvailable,
    },
    walletCaps: {
      accountCount: cappedAccountCount,
      pointsRemoved: cappedPoints,
    },
    warnings,
  };

  return {
    accounts,
    totals: {
      ...totals,
      totalUsdt,
    },
    reconciliation,
    snapshotHash: digestSnapshot(accounts, reconciliation),
  };
}