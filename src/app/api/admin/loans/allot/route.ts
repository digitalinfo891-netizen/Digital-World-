import { NextResponse } from "next/server";
import {
  LoanAsset,
  LoanStatus,
  LoanTransactionType,
  Prisma,
  UserRole,
} from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  userId: z.string().trim().min(1).max(191),
  asset: z.nativeEnum(LoanAsset),
  amount: z.string().trim().regex(
    /^(?:0|[1-9]\d{0,15})(?:\.\d{1,8})?$/,
    "Enter a positive amount with up to 8 decimal places."
  ),
  notes: z.string().trim().max(1000).optional().default(""),
});

export async function POST(request: Request) {
  try {
    const admin = await getCurrentUser();

    if (!admin) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    if (
      admin.role !== UserRole.ADMIN &&
      admin.role !== UserRole.SUPER_ADMIN
    ) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    if (admin.isDemo) {
      return NextResponse.json(
        { error: "Demo administrators cannot allot loans." },
        { status: 403 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body." },
        { status: 400 }
      );
    }

    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 }
      );
    }

    const { userId, asset, amount, notes } = parsed.data;
    const principal = new Prisma.Decimal(amount);

    if (!principal.isFinite() || !principal.gt(0)) {
      return NextResponse.json(
        { error: "Loan amount must be greater than zero." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        // Serialize all financial operations for this member.
        const lockedUsers = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "User"
          WHERE "id" = ${userId}
          FOR UPDATE
        `;

        if (lockedUsers.length !== 1) {
          return {
            error: "Member not found.",
            httpStatus: 404,
          } as const;
        }

        const member = await tx.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            name: true,
            role: true,
            isActive: true,
            isDemo: true,
          },
        });

        if (!member || !member.isActive) {
          return {
            error: "Member account is unavailable or inactive.",
            httpStatus: 404,
          } as const;
        }

        if (member.role !== UserRole.LEARNER) {
          return {
            error: "Loans can only be allotted to learner accounts.",
            httpStatus: 409,
          } as const;
        }

        if (member.isDemo) {
          return {
            error: "Demo members are not eligible for real loans.",
            httpStatus: 403,
          } as const;
        }

        // Create the separate asset-specific loan wallet if necessary.
        const wallet = await tx.loanWallet.upsert({
          where: {
            userId_asset: { userId, asset },
          },
          create: {
            userId,
            asset,
            balance: new Prisma.Decimal(0),
          },
          update: {},
        });

        await tx.$queryRaw`
          SELECT "id"
          FROM "LoanWallet"
          WHERE "id" = ${wallet.id}
          FOR UPDATE
        `;

        const currentWallet = await tx.loanWallet.findUnique({
          where: { id: wallet.id },
        });

        if (!currentWallet) {
          throw new Error("Loan wallet could not be loaded.");
        }

        const walletBefore = currentWallet.balance;
        const walletAfter = walletBefore.add(principal);
        const now = new Date();

        // Create the liability and opening outstanding principal.
        const loan = await tx.loan.create({
          data: {
            userId,
            createdById: admin.id,
            asset,
            principal,
            outstanding: principal,
            status: LoanStatus.ACTIVE,
            notes: notes || null,
          },
        });

        // Credit only the separate loan wallet.
        const walletUpdate = await tx.loanWallet.updateMany({
          where: {
            id: wallet.id,
            balance: walletBefore,
          },
          data: {
            balance: { increment: principal },
          },
        });

        if (walletUpdate.count !== 1) {
          throw new Error("Loan wallet balance changed. Please retry.");
        }

        const transaction = await tx.loanTransaction.create({
          data: {
            loanId: loan.id,
            walletId: wallet.id,
            userId,
            actorId: admin.id,
            type: LoanTransactionType.ALLOTMENT_CREDIT,
            amount: principal,
            walletBalanceBefore: walletBefore,
            walletBalanceAfter: walletAfter,
            outstandingBefore: new Prisma.Decimal(0),
            outstandingAfter: principal,
            reference: loan.id,
            note: notes || "Admin loan allotment",
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "LOAN_ALLOTTED",
            entityType: "Loan",
            entityId: loan.id,
            metadata: {
              memberId: userId,
              memberName: member.name,
              asset,
              principal: principal.toString(),
              outstanding: principal.toString(),
              walletId: wallet.id,
              walletBalanceBefore: walletBefore.toString(),
              walletBalanceAfter: walletAfter.toString(),
              transactionId: transaction.id,
            },
          },
        });

        return {
          message: "Loan allotted and loan wallet credited successfully.",
          loan: {
            id: loan.id,
            userId,
            memberName: member.name,
            asset,
            principal: principal.toString(),
            outstanding: principal.toString(),
            status: loan.status,
            createdAt: now,
          },
          wallet: {
            id: wallet.id,
            asset,
            balanceBefore: walletBefore.toString(),
            balanceAfter: walletAfter.toString(),
          },
          transactionId: transaction.id,
        } as const;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10000,
        timeout: 15000,
      }
    );

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.httpStatus }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Admin loan allotment failed:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || error.code === "P2002")
    ) {
      return NextResponse.json(
        { error: "Concurrent transaction detected. Refresh and retry." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Unable to allot loan. No partial transaction was committed." },
      { status: 500 }
    );
  }
}
