
import {
  PaymentPurpose,
  PaymentStatus,
  ReferralRewardComponent,
  RewardLedgerType,
  Prisma,
} from "@prisma/client";

const MAX_REFERRAL_LEVEL = 111;
const MAX_PAID_BONUS_LEVEL = 15;

const BASE_POINTS: Record<number, number> = {
  1: 5,
  2: 4,
  3: 3,
  4: 2,
};

const PAID_BONUS_POINTS: Record<number, number> = {
  1: 50,
  2: 10,
  3: 10,
  4: 5,
  5: 1,
  6: 1,
  7: 1,
  8: 1,
  9: 1,
  10: 1,
  11: 1,
  12: 1,
  13: 1,
  14: 1,
  15: 1,
};

type EligibleUser = {
  id: string;
  referredById: string | null;
  isDemo: boolean;
  demoConvertedAt: Date | null;
};

type RewardRow = Prisma.RewardLedgerCreateManyInput;

function isEligibleAt(user: EligibleUser, eventAt: Date): boolean {
  if (user.isDemo) return false;

  if (
    user.demoConvertedAt &&
    user.demoConvertedAt.getTime() > eventAt.getTime()
  ) {
    return false;
  }

  return true;
}

function getBasePoints(level: number): number {
  return BASE_POINTS[level] ?? (level >= 5 && level <= MAX_REFERRAL_LEVEL ? 1 : 0);
}

function makeRewardKey(
  component: ReferralRewardComponent,
  referrerId: string,
  referredUserId: string,
  level: number
): string {
  return `${component}:${referrerId}:${referredUserId}:${level}`;
}

async function wasPaidAt(
  tx: Prisma.TransactionClient,
  userId: string,
  eventAt: Date
): Promise<boolean> {
  const payment = await tx.payment.findFirst({
    where: {
      userId,
      status: PaymentStatus.CONFIRMED,
      purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
      verifiedAt: {
        lte: eventAt,
      },
    },
    select: {
      id: true,
    },
  });

  return Boolean(payment);
}

async function hasLegacyDirectPaidBonus(
  tx: Prisma.TransactionClient,
  referrerId: string,
  referredUserId: string
): Promise<boolean> {
  const legacyReward = await tx.rewardLedger.findFirst({
    where: {
      userId: referrerId,
      referredUserId,
      type: RewardLedgerType.REFERRAL_BONUS,
      points: 50,
      referralLevel: null,
      referralComponent: null,
      referralRewardKey: null,
    },
    select: {
      id: true,
    },
  });

  return Boolean(legacyReward);
}

/**
 * Processes referral rewards for one confirmed lifetime-membership payment.
 *
 * Call this inside the same Prisma transaction that confirms the payment.
 * Course purchases are deliberately ignored.
 *
 * BASE rewards:
 * - Awarded to eligible ancestors at levels 1–111.
 *
 * PAID_BONUS rewards:
 * - Awarded to historically paid eligible ancestors at levels 1–15.
 * - Also awarded to the newly paid member for qualifying existing
 *   historically paid descendants at levels 1–15.
 *
 * All relationship rewards are lifetime-idempotent through referralRewardKey.
 */

/**
 * Awards BASE referral points when a user registers.
 *
 * All registrations count, including demo registrations.
 * Demo users can also receive BASE rewards.
 *
 * Call this function inside the registration transaction.
 */
export async function processRegistrationBaseRewards(
  tx: Prisma.TransactionClient,
  newUserId: string
): Promise<{
  processed: boolean;
  reason?: string;
  newUserId: string;
  attemptedRewards: number;
  insertedRewards: number;
  attemptedPoints: number;
}> {
  const member = await tx.user.findUnique({
    where: { id: newUserId },
    select: {
      id: true,
      referredById: true,
      createdAt: true,
    },
  });

  if (!member) {
    return {
      processed: false,
      reason: "USER_NOT_FOUND",
      newUserId,
      attemptedRewards: 0,
      insertedRewards: 0,
      attemptedPoints: 0,
    };
  }

  const rows: RewardRow[] = [];
  const visited = new Set<string>([member.id]);

  let ancestorId = member.referredById;
  let level = 1;

  while (ancestorId && level <= MAX_REFERRAL_LEVEL) {
    if (visited.has(ancestorId)) break;

    visited.add(ancestorId);

    const ancestor = await tx.user.findUnique({
      where: { id: ancestorId },
      select: {
        id: true,
        referredById: true,
      },
    });

    if (!ancestor) break;

    const points = getBasePoints(level);

    if (points > 0) {
      rows.push({
        userId: ancestor.id,
        points,
        type: RewardLedgerType.REFERRAL_BONUS,
        description: `Referral base reward - Level ${level}`,
        referredUserId: member.id,
        paymentId: null,
        referralLevel: level,
        referralComponent: ReferralRewardComponent.BASE,
        referralRewardKey: makeRewardKey(
          ReferralRewardComponent.BASE,
          ancestor.id,
          member.id,
          level
        ),
        createdAt: member.createdAt,
      });
    }

    // Demo ancestors remain in the chain.
    // Levels are never compressed.
    ancestorId = ancestor.referredById;
    level += 1;
  }

  const attemptedPoints = rows.reduce(
    (total, row) => total + row.points,
    0
  );

  const result = rows.length
    ? await tx.rewardLedger.createMany({
        data: rows,
        skipDuplicates: true,
      })
    : { count: 0 };

  return {
    processed: true,
    newUserId,
    attemptedRewards: rows.length,
    insertedRewards: result.count,
    attemptedPoints,
  };
}

export async function processMembershipReferralRewards(
  tx: Prisma.TransactionClient,
  paymentId: string
): Promise<{
  processed: boolean;
  reason?: string;
  paymentId: string;
  attemptedRewards: number;
  insertedRewards: number;
  attemptedPoints: number;
  uplineRewards?: Array<{
    userId: string;
    points: number;
    referralLevel: number | null;
    referralComponent: ReferralRewardComponent | null;
    referredUserId: string | null;
  }>;
}> {
  const payment = await tx.payment.findUnique({
    where: {
      id: paymentId,
    },
    select: {
      id: true,
      userId: true,
      status: true,
      purpose: true,
      verifiedAt: true,
      user: {
        select: {
          id: true,
          referredById: true,
          isDemo: true,
          demoConvertedAt: true,
        },
      },
    },
  });

  if (!payment) {
    return {
      processed: false,
      reason: "PAYMENT_NOT_FOUND",
      paymentId,
      attemptedRewards: 0,
      insertedRewards: 0,
      attemptedPoints: 0,
    };
  }

  if (payment.status !== PaymentStatus.CONFIRMED) {
    return {
      processed: false,
      reason: "PAYMENT_NOT_CONFIRMED",
      paymentId,
      attemptedRewards: 0,
      insertedRewards: 0,
      attemptedPoints: 0,
    };
  }

  if (payment.purpose !== PaymentPurpose.LIFETIME_MEMBERSHIP) {
    return {
      processed: false,
      reason: "NOT_LIFETIME_MEMBERSHIP",
      paymentId,
      attemptedRewards: 0,
      insertedRewards: 0,
      attemptedPoints: 0,
    };
  }

  if (!payment.verifiedAt) {
    return {
      processed: false,
      reason: "PAYMENT_VERIFICATION_TIME_MISSING",
      paymentId,
      attemptedRewards: 0,
      insertedRewards: 0,
      attemptedPoints: 0,
    };
  }

  const eventAt = payment.verifiedAt;
  const member = payment.user;

  if (!isEligibleAt(member, eventAt)) {
    return {
      processed: false,
      reason: "MEMBER_NOT_ELIGIBLE_AT_EVENT",
      paymentId,
      attemptedRewards: 0,
      insertedRewards: 0,
      attemptedPoints: 0,
    };
  }

  const rows: RewardRow[] = [];
  const ancestorVisited = new Set<string>([member.id]);

  // ------------------------------------------------------------
  // 1. Walk upward through referredById and award PAID_BONUS.
  //    Demo nodes remain in the ancestry level count.
  // ------------------------------------------------------------

  let ancestorId = member.referredById;
  let level = 1;

  while (ancestorId && level <= MAX_REFERRAL_LEVEL) {
    if (ancestorVisited.has(ancestorId)) break;
    ancestorVisited.add(ancestorId);

    const ancestor = await tx.user.findUnique({
      where: {
        id: ancestorId,
      },
      select: {
        id: true,
        referredById: true,
        isDemo: true,
        demoConvertedAt: true,
      },
    });

    if (!ancestor) break;

    if (isEligibleAt(ancestor, eventAt)) {
      // Paid bonus applies only to levels 1–15.
      if (
        level <= MAX_PAID_BONUS_LEVEL &&
        (await wasPaidAt(tx, ancestor.id, eventAt))
      ) {
        const legacyExists =
          level === 1
            ? await hasLegacyDirectPaidBonus(tx, ancestor.id, member.id)
            : false;

        if (!legacyExists) {
          rows.push({
            userId: ancestor.id,
            points: PAID_BONUS_POINTS[level],
            type: RewardLedgerType.REFERRAL_BONUS,
            description: `Referral paid bonus - Level ${level}`,
            referredUserId: member.id,
            paymentId: payment.id,
            referralLevel: level,
            referralComponent: ReferralRewardComponent.PAID_BONUS,
            referralRewardKey: makeRewardKey(
              ReferralRewardComponent.PAID_BONUS,
              ancestor.id,
              member.id,
              level
            ),
            createdAt: eventAt,
          });
        }
      }
    }

    // Continue through demo ancestors too, so levels are never compressed.
    ancestorId = ancestor.referredById;
    level += 1;
  }

  // ------------------------------------------------------------
  // 2. The newly paid member receives PAID_BONUS for qualifying
  //    existing paid descendants up to fifteen referral levels.
  // ------------------------------------------------------------

  const descendantVisited = new Set<string>([member.id]);
  let currentParentIds = [member.id];

  for (
    let descendantLevel = 1;
    descendantLevel <= MAX_PAID_BONUS_LEVEL;
    descendantLevel += 1
  ) {
    if (currentParentIds.length === 0) break;

    const children = await tx.user.findMany({
      where: {
        referredById: {
          in: currentParentIds,
        },
      },
      select: {
        id: true,
        referredById: true,
        isDemo: true,
        demoConvertedAt: true,
      },
    });

    const nextParentIds: string[] = [];

    for (const descendant of children) {
      if (descendantVisited.has(descendant.id)) continue;
      descendantVisited.add(descendant.id);

      // Keep traversing through demo users, but never reward them.
      nextParentIds.push(descendant.id);

      if (!isEligibleAt(descendant, eventAt)) continue;

      const descendantWasPaid = await wasPaidAt(
        tx,
        descendant.id,
        eventAt
      );

      if (!descendantWasPaid) continue;

      const legacyExists =
        descendantLevel === 1
          ? await hasLegacyDirectPaidBonus(
              tx,
              member.id,
              descendant.id
            )
          : false;

      if (legacyExists) continue;

      rows.push({
        userId: member.id,
        points: PAID_BONUS_POINTS[descendantLevel],
        type: RewardLedgerType.REFERRAL_BONUS,
        description: `Referral paid bonus - Level ${descendantLevel}`,
        referredUserId: descendant.id,
paymentId: payment.id,
referralLevel: descendantLevel,
referralComponent: ReferralRewardComponent.PAID_BONUS,
        referralRewardKey: makeRewardKey(
          ReferralRewardComponent.PAID_BONUS,
          member.id,
          descendant.id,
          descendantLevel
        ),
        createdAt: eventAt,
      });
    }

    currentParentIds = nextParentIds;
  }

  // ------------------------------------------------------------
  // 3. Insert with duplicate protection.
  //    The unique referralRewardKey prevents repeat lifetime awards.
  // ------------------------------------------------------------

  if (rows.length === 0) {
    return {
      processed: true,
      paymentId,
      attemptedRewards: 0,
      insertedRewards: 0,
      attemptedPoints: 0,
    };
  }

  const attemptedPoints = rows.reduce(
    (total, row) => total + row.points,
    0
  );

  const insertedRows = await tx.rewardLedger.createManyAndReturn({
    data: rows,
    skipDuplicates: true,
    select: { userId: true, points: true, referralLevel: true, referralComponent: true, referredUserId: true },
  });

  return {
    processed: true,
    paymentId,
    attemptedRewards: rows.length,
    insertedRewards: insertedRows.length,
    attemptedPoints,
    uplineRewards: insertedRows.filter(row => row.userId !== payment.userId && row.referredUserId === payment.userId),
  };
}

/**
 * Batch BASE referral rewards for Book a Class.
 * Preserves the same rules as processRegistrationBaseRewards.
 */
export async function processRegistrationBaseRewardsBatch(
  tx: Prisma.TransactionClient,
  newUserIds: string[]
): Promise<{
  processed: boolean;
  attemptedRewards: number;
  insertedRewards: number;
  attemptedPoints: number;
}> {
  if (newUserIds.length === 0) {
    return {
      processed: true,
      attemptedRewards: 0,
      insertedRewards: 0,
      attemptedPoints: 0,
    };
  }

  const users = await tx.user.findMany({
    select: {
      id: true,
      referredById: true,
      createdAt: true,
    },
  });

  const userMap = new Map(users.map((user) => [user.id, user]));
  const rows: RewardRow[] = [];

  for (const newUserId of newUserIds) {
    const member = userMap.get(newUserId);
    if (!member) {
      throw new Error("REWARD_MEMBER_NOT_FOUND");
    }

    const visited = new Set<string>([member.id]);
    let ancestorId = member.referredById;
    let level = 1;

    while (ancestorId && level <= MAX_REFERRAL_LEVEL) {
      if (visited.has(ancestorId)) break;

      visited.add(ancestorId);

      const ancestor = userMap.get(ancestorId);
      if (!ancestor) break;

      const points = getBasePoints(level);

      if (points > 0) {
        rows.push({
          userId: ancestor.id,
          points,
          type: RewardLedgerType.REFERRAL_BONUS,
          description: `Referral base reward - Level ${level}`,
          referredUserId: member.id,
          paymentId: null,
          referralLevel: level,
          referralComponent: ReferralRewardComponent.BASE,
          referralRewardKey: makeRewardKey(
            ReferralRewardComponent.BASE,
            ancestor.id,
            member.id,
            level
          ),
          createdAt: member.createdAt,
        });
      }

      ancestorId = ancestor.referredById;
      level += 1;
    }
  }

  const attemptedPoints = rows.reduce(
    (total, row) => total + row.points,
    0
  );

  const result = rows.length
    ? await tx.rewardLedger.createMany({
        data: rows,
        skipDuplicates: true,
      })
    : { count: 0 };

  return {
    processed: true,
    attemptedRewards: rows.length,
    insertedRewards: result.count,
    attemptedPoints,
  };
}
