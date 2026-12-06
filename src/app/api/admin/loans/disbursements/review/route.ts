
import { NextResponse } from "next/server";
import {
  LoanDisbursementStatus,
  LoanTransactionType,
  Prisma,
  UserRole,
} from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


const schema = z.object({
  disbursementId: z.string().trim().min(1).max(191),
  action: z.enum(["PROCESSING", "COMPLETE", "REJECT", "CANCEL"]),
  transactionRef: z.string().trim().max(100).optional(),
  note: z.string().trim().max(1000).optional().default(""),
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
        { error: "Demo administrators cannot review disbursements." },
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

    const { disbursementId, action, note } = parsed.data;
    const transactionRef = parsed.data.transactionRef?.trim() ?? "";

    if (action === "COMPLETE" && !transactionRef) {
      return NextResponse.json(
        { error: "Enter the actual bank or blockchain transaction reference." },
        { status: 400 }
      );
    }

    if (
      (action === "REJECT" || action === "CANCEL") &&
      !note.trim()
    ) {
      return NextResponse.json(
        { error: "A reason is required for rejection or cancellation." },
        { status: 400 }
      );
    }

    if (action === "COMPLETE" && transactionRef.length > 100) {
      return NextResponse.json(
        { error: "Transaction reference is too long." },
        { status: 400 }
      );
    }

    const initial = await prisma.loanDisbursement.findUnique({
      where: { id: disbursementId },
      select: { loanId: true },
    });

    if (!initial) {
      return NextResponse.json(
        { error: "Disbursement not found." },
        { status: 404 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        // Lock loan first, matching the creation route's lock order.
        const lockedLoans = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Loan"
          WHERE "id" = ${initial.loanId}
          FOR UPDATE
        `;

        if (lockedLoans.length !== 1) {
          return { error: "Loan record not found.", status: 404 } as const;
        }

        const current = await tx.loanDisbursement.findUnique({
          where: { id: disbursementId },
        });

        if (!current || current.loanId !== initial.loanId) {
          return {
            error: "Disbursement not found.",
            status: 404,
          } as const;
        }

        const loan = await tx.loan.findUnique({
          where: { id: current.loanId },
        });

        if (!loan || loan.userId !== current.userId || loan.asset !== current.asset) {
          return {
            error: "Disbursement loan details are inconsistent.",
            status: 409,
          } as const;
        }

        if (loan.userId === admin.id || loan.userId.length === 0) {
          // No special self-disbursement restriction; this branch only
          // guards against malformed member references.
          if (loan.userId.length === 0) {
            return {
              error: "Invalid loan member.",
              status: 409,
            } as const;
          }
        }

        const member = await tx.user.findUnique({
          where: { id: loan.userId },
          select: { id: true, isDemo: true },
        });

        if (!member || member.isDemo) {
          return {
            error: "Demo or missing members cannot receive loan disbursements.",
            status: 403,
          } as const;
        }

        const wallet = await tx.loanWallet.findUnique({
          where: {
            userId_asset: {
              userId: loan.userId,
              asset: loan.asset,
            },
          },
        });

        if (!wallet) {
          return {
            error: "Loan wallet not found.",
            status: 404,
          } as const;
        }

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
            error: "Loan wallet could not be loaded.",
            status: 404,
          } as const;
        }

        // Re-read the disbursement after acquiring the wallet lock.
        const disbursement = await tx.loanDisbursement.findUnique({
          where: { id: disbursementId },
        });

        if (
          !disbursement ||
          disbursement.status !== LoanDisbursementStatus.PENDING &&
          disbursement.status !== LoanDisbursementStatus.PROCESSING
        ) {
          return {
            error: "This disbursement has already been reviewed or is no longer pending.",
            status: 409,
          } as const;
        }

        const now = new Date();

        if (action === "PROCESSING") {
          const updated = await tx.loanDisbursement.updateMany({
            where: {
              id: disbursement.id,
              status: {
                in: [
                  LoanDisbursementStatus.PENDING,
                  LoanDisbursementStatus.PROCESSING,
                ],
              },
            },
            data: {
              status: LoanDisbursementStatus.PROCESSING,
              processedById: admin.id,
              adminNote: note || disbursement.adminNote,
            },
          });

          if (updated.count !== 1) {
            return {
              error: "Disbursement status changed. Refresh and try again.",
              status: 409,
            } as const;
          }

          await tx.auditLog.create({
            data: {
              actorId: admin.id,
              action: "LOAN_DISBURSEMENT_PROCESSING",
              entityType: "LoanDisbursement",
              entityId: disbursement.id,
              metadata: {
                loanId: loan.id,
                userId: loan.userId,
                asset: loan.asset,
                amount: disbursement.amount.toString(),
              },
            },
          });

          return {
            success: true,
            message: "Disbursement marked as processing.",
            status: 200,
          } as const;
        }

        if (action === "REJECT" || action === "CANCEL") {
          const nextStatus =
            action === "REJECT"
              ? LoanDisbursementStatus.REJECTED
              : LoanDisbursementStatus.CANCELLED;

          const updated = await tx.loanDisbursement.updateMany({
            where: {
              id: disbursement.id,
              status: {
                in: [
                  LoanDisbursementStatus.PENDING,
                  LoanDisbursementStatus.PROCESSING,
                ],
              },
            },
            data: {
              status: nextStatus,
              processedById: admin.id,
              processedAt: now,
              adminNote: note,
            },
          });

          if (updated.count !== 1) {
            return {
              error: "Disbursement status changed. Refresh and try again.",
              status: 409,
            } as const;
          }

          await tx.auditLog.create({
            data: {
              actorId: admin.id,
              action:
                action === "REJECT"
                  ? "LOAN_DISBURSEMENT_REJECTED"
                  : "LOAN_DISBURSEMENT_CANCELLED",
              entityType: "LoanDisbursement",
              entityId: disbursement.id,
              metadata: {
                loanId: loan.id,
                userId: loan.userId,
                asset: loan.asset,
                amount: disbursement.amount.toString(),
                note,
              },
            },
          });

          return {
            success: true,
            message:
              action === "REJECT"
                ? "Disbursement rejected. Reserved funds are released."
                : "Disbursement cancelled. Reserved funds are released.",
            status: 200,
          } as const;
        }

        // COMPLETE: validate the actual transfer reference.
        if (disbursement.destinationType === "USDT_WALLET") {
          if (!/^0x[a-fA-F0-9]{64}$/.test(transactionRef)) {
            return {
              error: "Enter a valid EVM transaction hash for the USDT transfer.",
              status: 400,
            } as const;
          }
        } else if (!/^[A-Za-z0-9-]{6,100}$/.test(transactionRef)) {
          return {
            error: "Enter a valid bank transfer reference.",
            status: 400,
          } as const;
        }

        const otherReservations = await tx.loanDisbursement.aggregate({
          where: {
            userId: loan.userId,
            asset: loan.asset,
            id: { not: disbursement.id },
            status: {
              in: [
                LoanDisbursementStatus.PENDING,
                LoanDisbursementStatus.PROCESSING,
              ],
            },
          },
          _sum: { amount: true },
        });

        const reservedElsewhere =
          otherReservations._sum.amount ?? new Prisma.Decimal(0);

        const remainingAfterDebit =
          currentWallet.balance.sub(disbursement.amount);

        if (
          remainingAfterDebit.lt(0) ||
          remainingAfterDebit.lt(reservedElsewhere)
        ) {
          return {
            error: "Wallet balance is insufficient after accounting for other pending disbursements.",
            status: 409,
          } as const;
        }

        const walletDebit = await tx.loanWallet.updateMany({
          where: {
            id: currentWallet.id,
            balance: { gte: disbursement.amount },
          },
          data: {
            balance: { decrement: disbursement.amount },
          },
        });

        if (walletDebit.count !== 1) {
          return {
            error: "Wallet balance changed. Refresh and try again.",
            status: 409,
          } as const;
        }

        const updated = await tx.loanDisbursement.updateMany({
          where: {
            id: disbursement.id,
            status: {
              in: [
                LoanDisbursementStatus.PENDING,
                LoanDisbursementStatus.PROCESSING,
              ],
            },
          },
          data: {
            status: LoanDisbursementStatus.COMPLETED,
            transactionRef,
            processedById: admin.id,
            processedAt: now,
            adminNote: note || disbursement.adminNote,
          },
        });

        if (updated.count !== 1) {
          throw new Error("Disbursement status changed during completion.");
        }

        const walletBalanceAfter =
          currentWallet.balance.sub(disbursement.amount);

        await tx.loanTransaction.create({
          data: {
            loanId: loan.id,
            walletId: currentWallet.id,
            userId: loan.userId,
            actorId: admin.id,
            type: LoanTransactionType.EXTERNAL_DISBURSEMENT,
            amount: disbursement.amount,
            walletBalanceBefore: currentWallet.balance,
            walletBalanceAfter,
            outstandingBefore: loan.outstanding,
            outstandingAfter: loan.outstanding,
            disbursementId: disbursement.id,
            reference: transactionRef,
            note: note || "Admin-confirmed external loan disbursement.",
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "LOAN_DISBURSEMENT_COMPLETED",
            entityType: "LoanDisbursement",
            entityId: disbursement.id,
            metadata: {
              loanId: loan.id,
              userId: loan.userId,
              asset: loan.asset,
              amount: disbursement.amount.toString(),
              transactionRef,
              walletBalanceBefore: currentWallet.balance.toString(),
              walletBalanceAfter: walletBalanceAfter.toString(),
              outstandingUnchanged: loan.outstanding.toString(),
            },
          },
        });

        return {
          success: true,
          message: "Disbursement completed and loan wallet debited.",
          status: 200,
          walletBalance: walletBalanceAfter.toString(),
          outstanding: loan.outstanding.toString(),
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
        { status: result.status }
      );
    }

    return NextResponse.json(result, { status: result.status });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This transaction reference has already been used." },
        { status: 409 }
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "A concurrent transaction occurred. Please retry." },
        { status: 409 }
      );
    }

    console.error("Admin loan disbursement review error:", error);

    return NextResponse.json(
      { error: "Unable to review loan disbursement." },
      { status: 500 }
    );
  }
}
