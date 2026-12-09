
import {
  BinaryPosition,
  LoanAsset,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
} from "@prisma/client";

type MilestoneComponent = {
  component: string;
  amount: string;
  destination: "USDT" | "LOAN_WALLET" | "UPGRADE_WALLET";
};

type NodeStats = {
  paidSubtree: number;
  qualifyingPrincipalSubtree: number;
  completePaidDepth: number;
};

type ProcessorSummary = {
  processedUsers: number;
  rewardsCreated: number;
  usdtCredited: string;
  loanWalletCredited: string;
  upgradeWalletCredited: string;
};

const MILESTONES: Record<
  string,
  { components: MilestoneComponent[] }
> = {
  STUDENT: {
    components: [
      { component: "UPGRADE", amount: "4", destination: "UPGRADE_WALLET" },
    ],
  },
  MONITOR: {
    components: [
      { component: "SPILL_ENTRY", amount: "8", destination: "USDT" },
      { component: "UPGRADE", amount: "4", destination: "UPGRADE_WALLET" },
      { component: "LOAN", amount: "4", destination: "LOAN_WALLET" },
    ],
  },
  TEACHER: {
    components: [
      { component: "SPILL_ENTRY", amount: "12", destination: "USDT" },
      { component: "UPGRADE", amount: "12", destination: "UPGRADE_WALLET" },
      { component: "LOAN", amount: "8", destination: "LOAN_WALLET" },
    ],
  },
  PRINCIPAL: {
    components: [
      { component: "SPILL_ENTRY", amount: "72", destination: "USDT" },
      { component: "UPGRADE", amount: "100", destination: "UPGRADE_WALLET" },
      { component: "LOAN", amount: "20", destination: "LOAN_WALLET" },
    ],
  },
};

export async function processBinaryMilestoneRewards(
  tx: Prisma.TransactionClient,
  paymentId: string,
): Promise<ProcessorSummary> {
  const summary: ProcessorSummary = {
    processedUsers: 0,
    rewardsCreated: 0,
    usdtCredited: "0",
    loanWalletCredited: "0",
    upgradeWalletCredited: "0",
  };

  // Only confirmed lifetime membership payments trigger milestones.
  const payment = await tx.payment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      userId: true,
      purpose: true,
      status: true,
      verifiedAt: true,
    },
  });

  if (
    !payment ||
    payment.purpose !== PaymentPurpose.LIFETIME_MEMBERSHIP ||
    payment.status !== PaymentStatus.CONFIRMED ||
    !payment.verifiedAt
  ) {
    return summary;
  }

  const eventAt = payment.verifiedAt;

  // The newly paid member must have a binary placement.
  const paidMemberPlacement = await tx.binaryPlacement.findUnique({
    where: { userId: payment.userId },
    select: {
      id: true,
      parentId: true,
    },
  });

  if (!paidMemberPlacement) {
    return summary;
  }

  // Load binary placements and genuine-account eligibility information.
  const placements = await tx.binaryPlacement.findMany({
    select: {
      id: true,
      userId: true,
      parentId: true,
      position: true,
      depth: true,
      user: {
        select: {
          id: true,
          isDemo: true,
          demoConvertedAt: true,
        },
      },
    },
  });

  const placementById = new Map(
    placements.map((placement) => [placement.id, placement]),
  );

  const childrenByParent = new Map<
    string,
    typeof placements
  >();

  for (const placement of placements) {
    if (!placement.parentId) continue;

    const children = childrenByParent.get(placement.parentId) ?? [];
    children.push(placement);
    childrenByParent.set(placement.parentId, children);
  }

  const userIds = placements.map((placement) => placement.userId);

  // A member must be genuine at the payment confirmation time.
  const eligibleGenuineUserIds = new Set(
    placements
      .filter(
        (placement) =>
          !placement.user.isDemo &&
          (!placement.user.demoConvertedAt ||
            placement.user.demoConvertedAt <= eventAt),
      )
      .map((placement) => placement.userId),
  );

  // A confirmed lifetime membership makes a genuine member eligible.
  const confirmedPayments = await tx.payment.findMany({
    where: {
      userId: { in: userIds },
      purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
      status: PaymentStatus.CONFIRMED,
      verifiedAt: {
        not: null,
        lte: eventAt,
      },
    },
    select: {
      userId: true,
      verifiedAt: true,
    },
  });

  const demoConversionByUserId = new Map(
    placements.map((placement) => [
      placement.userId,
      placement.user.demoConvertedAt,
    ]),
  );

  const eligiblePaidUserIds = new Set(
    confirmedPayments
      .filter((item) => {
        const conversionAt = demoConversionByUserId.get(item.userId);

        return (
          eligibleGenuineUserIds.has(item.userId) &&
          (!conversionAt ||
            (item.verifiedAt !== null && item.verifiedAt >= conversionAt))
        );
      })
      .map((item) => item.userId),
  );

  // Calculate subtree counts from deepest placement to root.
  // This assumes BinaryPlacement.depth is consistent with parentId.
  const orderedPlacements = [...placements].sort(
    (a, b) => b.depth - a.depth,
  );

  const statsByPlacementId = new Map<string, NodeStats>();

  for (const placement of orderedPlacements) {
    const children = childrenByParent.get(placement.id) ?? [];
    const paidSelf = eligiblePaidUserIds.has(placement.userId);

    let paidDescendants = 0;
    let qualifyingPrincipalDescendants = 0;

    for (const child of children) {
      const childStats = statsByPlacementId.get(child.id);
      if (!childStats) continue;

      paidDescendants += childStats.paidSubtree;
      qualifyingPrincipalDescendants +=
        childStats.qualifyingPrincipalSubtree;
    }

    const leftChild = children.find(
      (child) => child.position === BinaryPosition.LEFT,
    );
    const rightChild = children.find(
      (child) => child.position === BinaryPosition.RIGHT,
    );

    const leftStats = leftChild
      ? statsByPlacementId.get(leftChild.id)
      : undefined;
    const rightStats = rightChild
      ? statsByPlacementId.get(rightChild.id)
      : undefined;

    const paidSubtree = paidDescendants + (paidSelf ? 1 : 0);

    // Depth includes this member. Each additional level requires
    // both LEFT and RIGHT subtrees to be complete and fully paid.
    const completePaidDepth = paidSelf
      ? 1 +
        Math.min(
          leftStats?.completePaidDepth ?? 0,
          rightStats?.completePaidDepth ?? 0,
        )
      : 0;

    // A Principal candidate needs at least 32 paid descendants
    // and a complete four-level paid matrix below themselves.
    const qualifyingPrincipalSelf =
      paidSelf && paidDescendants >= 32 && completePaidDepth >= 5;

    statsByPlacementId.set(placement.id, {
      paidSubtree,
      qualifyingPrincipalSubtree:
        qualifyingPrincipalDescendants +
        (qualifyingPrincipalSelf ? 1 : 0),
      completePaidDepth,
    });
  }

  // Only the newly paid member and their binary ancestors
  // can be affected by this payment.
  const recipients: typeof placements = [];
  const visited = new Set<string>();

  let currentPlacementId: string | null = paidMemberPlacement.id;

  while (currentPlacementId && !visited.has(currentPlacementId)) {
    visited.add(currentPlacementId);

    const placement = placementById.get(currentPlacementId);
    if (!placement) break;

    recipients.push(placement);
    currentPlacementId = placement.parentId;
  }

  for (const recipient of recipients) {
    // Reward recipients must themselves be genuine paid members.
    if (!eligiblePaidUserIds.has(recipient.userId)) continue;

    const recipientStats = statsByPlacementId.get(recipient.id);
    if (!recipientStats) continue;

    const children = childrenByParent.get(recipient.id) ?? [];

    const leftChild = children.find(
      (child) => child.position === BinaryPosition.LEFT,
    );

    const rightChild = children.find(
      (child) => child.position === BinaryPosition.RIGHT,
    );

    const leftPaid = leftChild
      ? statsByPlacementId.get(leftChild.id)?.paidSubtree ?? 0
      : 0;

    const rightPaid = rightChild
      ? statsByPlacementId.get(rightChild.id)?.paidSubtree ?? 0
      : 0;

    const paidDownline = recipientStats.paidSubtree - 1;

    // Count qualifying Principal candidates anywhere below this recipient.
    const principalQualifiersInDownline = children.reduce(
      (total, child) =>
        total +
        (statsByPlacementId.get(child.id)
          ?.qualifyingPrincipalSubtree ?? 0),
      0,
    );

    const qualifiedMilestones: Array<{
      milestone: string;
      components: MilestoneComponent[];
    }> = [];

    // Student requires both immediate binary positions to be genuine paid members.
    if (
      leftChild &&
      rightChild &&
      eligiblePaidUserIds.has(leftChild.userId) &&
      eligiblePaidUserIds.has(rightChild.userId)
    ) {
      qualifiedMilestones.push({
        milestone: "STUDENT",
        components: MILESTONES.STUDENT.components,
      });
    }

    // Depth 5 = recipient + four complete downline levels (30 positions).
    if (paidDownline >= 16 && recipientStats.completePaidDepth >= 5) {
      qualifiedMilestones.push({
        milestone: "MONITOR",
        components: MILESTONES.MONITOR.components,
      });
    }

    // Depth 6 = recipient + five complete downline levels (62 positions).
    if (paidDownline >= 32 && recipientStats.completePaidDepth >= 6) {
      qualifiedMilestones.push({
        milestone: "TEACHER",
        components: MILESTONES.TEACHER.components,
      });
    }

    if (principalQualifiersInDownline >= 16) {
      qualifiedMilestones.push({
        milestone: "PRINCIPAL",
        components: MILESTONES.PRINCIPAL.components,
      });
    }

    if (qualifiedMilestones.length === 0) continue;

    summary.processedUsers += 1;

    for (const milestone of qualifiedMilestones) {
      for (const component of milestone.components) {
        const idempotencyKey =
          `${recipient.userId}:${milestone.milestone}:${component.component}`;

        // Unique idempotency key prevents duplicate reward creation.
        const inserted = await tx.milestoneReward.createMany({
          data: [
            {
              userId: recipient.userId,
              milestone: milestone.milestone,
              component: component.component,
              amount: component.amount,
              triggerPaymentId: payment.id,
              idempotencyKey,
            },
          ],
          skipDuplicates: true,
        });

        if (inserted.count === 0) continue;

        const reward = await tx.milestoneReward.findUnique({
          where: { idempotencyKey },
          select: { id: true },
        });

        if (!reward) {
          throw new Error(
            `Milestone reward could not be retrieved: ${idempotencyKey}`,
          );
        }

        if (component.destination === "USDT") {
          await tx.usdtLedger.create({
            data: {
              userId: recipient.userId,
              amount: component.amount,
              type: `MILESTONE_${component.component}`,
              description:
                `${milestone.milestone} milestone - ${component.component}`,
              milestoneRewardId: reward.id,
            },
          });

          summary.usdtCredited = (
            Number(summary.usdtCredited) + Number(component.amount)
          ).toString();
        } else if (component.destination === "LOAN_WALLET") {
          // This is a non-repayable reward credit, not a loan allotment.
          const wallet = await tx.loanWallet.upsert({
            where: {
              userId_asset: {
                userId: recipient.userId,
                asset: LoanAsset.USDT,
              },
            },
            create: {
              userId: recipient.userId,
              asset: LoanAsset.USDT,
              balance: "0",
            },
            update: {},
            select: {
              id: true,
            },
          });

          await tx.loanWallet.update({
            where: { id: wallet.id },
            data: {
              balance: {
                increment: new Prisma.Decimal(component.amount),
              },
            },
          });

          await tx.loanWalletRewardCredit.create({
            data: {
              userId: recipient.userId,
              walletId: wallet.id,
              milestoneRewardId: reward.id,
              amount: component.amount,
              description:
                `${milestone.milestone} milestone - non-repayable loan wallet reward`,
            },
          });

          summary.loanWalletCredited = (
            Number(summary.loanWalletCredited) + Number(component.amount)
          ).toString();
        } else {
          const wallet = await tx.upgradeWallet.upsert({
            where: { userId: recipient.userId },
            create: { userId: recipient.userId, balance: "0" },
            update: {},
            select: { id: true, balance: true },
          });
          const balanceBefore = wallet.balance;
          const amount = new Prisma.Decimal(component.amount);
          const balanceAfter = balanceBefore.plus(amount);

          await tx.upgradeWallet.update({
            where: { id: wallet.id },
            data: { balance: { increment: amount } },
          });

          await tx.upgradeWalletTransaction.create({
            data: {
              userId: recipient.userId,
              walletId: wallet.id,
              milestoneRewardId: reward.id,
              type: "MILESTONE_UPGRADE_CREDIT",
              amount,
              balanceBefore,
              balanceAfter,
              description: `${milestone.milestone} milestone - Upgrade Wallet credit`,
            },
          });
          summary.upgradeWalletCredited = (
            Number(summary.upgradeWalletCredited) + Number(component.amount)
          ).toString();
        }

        summary.rewardsCreated += 1;
      }
    }
  }

  return summary;
}
