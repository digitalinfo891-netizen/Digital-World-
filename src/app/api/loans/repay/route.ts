
import { NextResponse } from "next/server";
import {
  LoanStatus,
  LoanTransactionType,
  Prisma,
} from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  loanId: z.string().trim().min(1).max(191),
  amount: z.string().trim().regex(
    /^(?:0|[1-9]\d{0,15})(?:\.\d{1,8})?$/,
    "Enter a positive amount with up to 8 decimal places."
  ),
});

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    if (user.isDemo) {
      return NextResponse.json(
        { error: "Demo accounts cannot make real loan repayments." },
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

    const { loanId, amount } = parsed.data;
    const repaymentAmount = new Prisma.Decimal(amount);

    if (!repaymentAmount.isFinite() || !repaymentAmount.gt(0)) {
      return NextResponse.json(
        { error: "Repayment amount must be greater than zero." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        // Lock the loan before checking its current outstanding balance.
        const lockedLoans = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Loan"
          WHERE "id" = ${loanId}
            AND "userId" = ${user.id}
          FOR UPDATE
        `;

        if (lockedLoans.length !== 1) {
          return {
            error: "Loan not found.",
            httpStatus: 404,
          } as const;
        }

        const loan = await tx.loan.findUnique({
          where: { id: loanId },
        });

        if (!loan || loan.userId !== user.id) {
          return {
            error: "Loan not found.",
            httpStatus: 404,
          } as const;
        }

        if (loan.status !== LoanStatus.ACTIVE) {
          return {
            error: "Only active loans can be repaid.",
            httpStatus: 409,
          } as const;
        }

        if (repaymentAmount.gt(loan.outstanding)) {
          return {
            error: `Repayment exceeds outstanding principal of ${loan.outstanding.toString()} ${loan.asset}.`,
            httpStatus: 409,
          } as const;
        }

        const wallet = await tx.loanWallet.findUnique({
          where: {
            userId_asset: {
              userId: user.id,
              asset: loan.asset,
            },
          },
        });

        if (!wallet) {
          return {
            error: "No loan wallet exists for this asset.",
            httpStatus: 409,
          } as const;
        }

        // Lock the asset-specific wallet before checking its balance.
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
          return {
            error: "Loan wallet not found.",
            httpStatus: 404,
          } as const;
        }

        if (currentWallet.balance.lt(repaymentAmount)) {
          return {
            error: `Insufficient loan wallet balance. Available: ${currentWallet.balance.toString()} ${loan.asset}.`,
            httpStatus: 409,
          } as const;
        }

        const walletBefore = currentWallet.balance;
        const walletAfter = walletBefore.sub(repaymentAmount);

        const outstandingBefore = loan.outstanding;
        const outstandingAfter = outstandingBefore.sub(repaymentAmount);

        const newStatus = outstandingAfter.isZero()
          ? LoanStatus.CLOSED
          : LoanStatus.ACTIVE;

        // Debit the member's loan wallet.
        const walletUpdate = await tx.loanWallet.updateMany({
          where: {
            id: wallet.id,
            balance: walletBefore,
          },
          data: {
            balance: { decrement: repaymentAmount },
          },
        });

        if (walletUpdate.count !== 1) {
          throw new Error("Loan wallet changed during repayment.");
        }

        // Reduce outstanding principal exactly once.
        const loanUpdate = await tx.loan.updateMany({
          where: {
            id: loan.id,
            userId: user.id,
            status: LoanStatus.ACTIVE,
            outstanding: outstandingBefore,
          },
          data: {
            outstanding: outstandingAfter,
            status: newStatus,
          },
        });

        if (loanUpdate.count !== 1) {
          throw new Error("Loan balance changed during repayment.");
        }

        const transaction = await tx.loanTransaction.create({
          data: {
            loanId: loan.id,
            walletId: wallet.id,
            userId: user.id,
            actorId: user.id,
            type: LoanTransactionType.INTERNAL_REPAYMENT,
            amount: repaymentAmount,
            walletBalanceBefore: walletBefore,
            walletBalanceAfter: walletAfter,
            outstandingBefore,
            outstandingAfter,
            reference: `INTERNAL-${loan.id}`,
            note: "Member internal loan wallet repayment",
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: "LOAN_INTERNAL_REPAYMENT",
            entityType: "Loan",
            entityId: loan.id,
            metadata: {
              memberId: user.id,
              asset: loan.asset,
              repaymentAmount: repaymentAmount.toString(),
              walletBalanceBefore: walletBefore.toString(),
              walletBalanceAfter: walletAfter.toString(),
              outstandingBefore: outstandingBefore.toString(),
              outstandingAfter: outstandingAfter.toString(),
              loanStatus: newStatus,
              transactionId: transaction.id,
            },
          },
        });

        return {
          message: "Internal loan repayment completed successfully.",
          repayment: {
            loanId: loan.id,
            asset: loan.asset,
            amount: repaymentAmount.toString(),
            outstandingBefore: outstandingBefore.toString(),
            outstandingAfter: outstandingAfter.toString(),
            loanStatus: newStatus,
          },
          wallet: {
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

    return NextResponse.json(result);
  } catch (error) {
    console.error("Internal loan repayment failed:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || error.code === "P2002")
    ) {
      return NextResponse.json(
        { error: "Concurrent repayment detected. Refresh and retry." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Unable to process internal loan repayment." },
      { status: 500 }
    );
  }
}
