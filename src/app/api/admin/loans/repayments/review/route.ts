
import {
  LoanRepaymentStatus,
  LoanStatus,
  LoanTransactionType,
  Prisma,
  UserRole,
} from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const admin = await getCurrentUser();

    if (
      !admin ||
      admin.isDemo ||
      (admin.role !== UserRole.ADMIN &&
        admin.role !== UserRole.SUPER_ADMIN)
    ) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request." },
        { status: 400 },
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid review request." },
        { status: 400 },
      );
    }

    const input = body as Record<string, unknown>;
    const repaymentId =
      typeof input.repaymentId === "string"
        ? input.repaymentId.trim()
        : "";
    const action = input.action;
    const adminNote =
      typeof input.adminNote === "string"
        ? input.adminNote.trim()
        : "";

    if (!repaymentId || repaymentId.length > 100) {
      return NextResponse.json(
        { error: "Provide a valid repayment ID." },
        { status: 400 },
      );
    }

    if (action !== "APPROVE" && action !== "REJECT") {
      return NextResponse.json(
        { error: "Select APPROVE or REJECT." },
        { status: 400 },
      );
    }

    if (adminNote.length > 2000) {
      return NextResponse.json(
        { error: "Admin note cannot exceed 2000 characters." },
        { status: 400 },
      );
    }

    if (action === "REJECT" && !adminNote) {
      return NextResponse.json(
        { error: "Provide a reason when rejecting a repayment." },
        { status: 400 },
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const repayment = await tx.loanRepayment.findUnique({
          where: { id: repaymentId },
          select: {
            id: true,
            loanId: true,
            userId: true,
            status: true,
            method: true,
            paymentAmount: true,
            paymentCurrency: true,
            loanAmount: true,
            transactionRef: true,
          },
        });

        if (!repayment) {
          throw new Error("REPAYMENT_NOT_FOUND");
        }

        if (repayment.status !== LoanRepaymentStatus.UNDER_REVIEW) {
          throw new Error("REPAYMENT_NOT_REVIEWABLE");
        }

        // Lock the loan row before changing outstanding principal.
        const lockedLoans = await tx.$queryRaw<
          Array<{ id: string; outstanding: Prisma.Decimal; status: LoanStatus }>
        >`
          SELECT "id", "outstanding", "status"
          FROM "Loan"
          WHERE "id" = ${repayment.loanId}
          FOR UPDATE
        `;

        const loan = lockedLoans[0];

        if (!loan || loan.status !== LoanStatus.ACTIVE) {
          throw new Error("LOAN_NOT_ACTIVE");
        }

        const now = new Date();

        if (action === "REJECT") {
          const transition = await tx.loanRepayment.updateMany({
            where: {
              id: repayment.id,
              status: LoanRepaymentStatus.UNDER_REVIEW,
            },
            data: {
              status: LoanRepaymentStatus.REJECTED,
              reviewedById: admin.id,
              reviewedAt: now,
              adminNote: adminNote || null,
            },
          });

          if (transition.count !== 1) {
            throw new Error("REPAYMENT_REVIEW_CONFLICT");
          }

          await tx.auditLog.create({
            data: {
              actorId: admin.id,
              action: "LOAN_EXTERNAL_REPAYMENT_REJECTED",
              entityType: "LoanRepayment",
              entityId: repayment.id,
              metadata: {
                loanId: repayment.loanId,
                userId: repayment.userId,
                paymentAmount: repayment.paymentAmount.toString(),
                paymentCurrency: repayment.paymentCurrency,
                loanAmount: repayment.loanAmount.toString(),
                transactionRef: repayment.transactionRef,
                adminNote,
              },
            },
          });

          return {
            action: "REJECTED" as const,
            repaymentId: repayment.id,
            outstanding: loan.outstanding.toString(),
          };
        }

        const repaymentAmount = repayment.loanAmount;

        if (
          repaymentAmount.lessThanOrEqualTo(0) ||
          repaymentAmount.greaterThan(loan.outstanding)
        ) {
          throw new Error("REPAYMENT_EXCEEDS_OUTSTANDING");
        }

        const outstandingBefore = loan.outstanding;
        const outstandingAfter = outstandingBefore.sub(repaymentAmount);
        const isClosed = outstandingAfter.isZero();

        const loanUpdate = await tx.loan.updateMany({
          where: {
            id: loan.id,
            status: LoanStatus.ACTIVE,
            outstanding: outstandingBefore,
          },
          data: {
            outstanding: outstandingAfter,
            ...(isClosed ? { status: LoanStatus.CLOSED } : {}),
          },
        });

        if (loanUpdate.count !== 1) {
          throw new Error("LOAN_UPDATE_CONFLICT");
        }

        const transition = await tx.loanRepayment.updateMany({
          where: {
            id: repayment.id,
            status: LoanRepaymentStatus.UNDER_REVIEW,
          },
          data: {
            status: LoanRepaymentStatus.APPROVED,
            reviewedById: admin.id,
            reviewedAt: now,
            adminNote: adminNote || null,
          },
        });

        if (transition.count !== 1) {
          throw new Error("REPAYMENT_REVIEW_CONFLICT");
        }

        await tx.loanTransaction.create({
          data: {
            loanId: loan.id,
            userId: repayment.userId,
            actorId: admin.id,
            type: LoanTransactionType.EXTERNAL_REPAYMENT,
            amount: repaymentAmount,
            outstandingBefore,
            outstandingAfter,
            repaymentId: repayment.id,
            reference: repayment.transactionRef,
            note: adminNote || "External repayment verified and approved.",
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "LOAN_EXTERNAL_REPAYMENT_APPROVED",
            entityType: "LoanRepayment",
            entityId: repayment.id,
            metadata: {
              loanId: repayment.loanId,
              userId: repayment.userId,
              paymentAmount: repayment.paymentAmount.toString(),
              paymentCurrency: repayment.paymentCurrency,
              loanAmount: repaymentAmount.toString(),
              outstandingBefore: outstandingBefore.toString(),
              outstandingAfter: outstandingAfter.toString(),
              transactionRef: repayment.transactionRef,
              loanClosed: isClosed,
              adminNote,
            },
          },
        });

        return {
          action: "APPROVED" as const,
          repaymentId: repayment.id,
          outstandingBefore: outstandingBefore.toString(),
          outstandingAfter: outstandingAfter.toString(),
          loanClosed: isClosed,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10000,
        timeout: 15000,
      },
    );

    return NextResponse.json({
      success: true,
      result,
      message:
        action === "APPROVE"
          ? "Repayment approved and loan balance updated."
          : "Repayment rejected. Loan balance was not changed.",
    });
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, string> = {
        REPAYMENT_NOT_FOUND: "Repayment not found.",
        REPAYMENT_NOT_REVIEWABLE:
          "This repayment has already been reviewed or is not awaiting review.",
        LOAN_NOT_ACTIVE: "The associated loan is not active.",
        REPAYMENT_EXCEEDS_OUTSTANDING:
          "The repayment exceeds the current outstanding principal.",
        LOAN_UPDATE_CONFLICT:
          "The loan balance changed during review. Please retry.",
        REPAYMENT_REVIEW_CONFLICT:
          "Another administrator has already reviewed this repayment.",
      };

      if (messages[error.message]) {
        const conflict = [
          "REPAYMENT_NOT_REVIEWABLE",
          "REPAYMENT_EXCEEDS_OUTSTANDING",
          "LOAN_UPDATE_CONFLICT",
          "REPAYMENT_REVIEW_CONFLICT",
        ].includes(error.message);

        return NextResponse.json(
          { error: messages[error.message] },
          { status: conflict ? 409 : 404 },
        );
      }
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "Concurrent update detected. Please retry the review." },
        { status: 409 },
      );
    }

    console.error("Loan repayment review failed:", error);

    return NextResponse.json(
      { error: "Unable to review loan repayment." },
      { status: 500 },
    );
  }
}
