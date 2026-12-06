
import { NextResponse } from "next/server";
import {
  LoanAsset,
  LoanDisbursementStatus,
  LoanStatus,
  Prisma,
  UserRole,
} from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


const schema = z.object({
  loanId: z.string().trim().min(1).max(191),
  amount: z.string().trim().regex(
    /^(?:0|[1-9]\d{0,15})(?:\.\d{1,8})?$/,
    "Enter a valid positive amount with up to 8 decimal places."
  ),
  destinationType: z.enum(["BANK", "USDT_WALLET"]),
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
        { error: "Demo administrators cannot process loan disbursements." },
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

    const { loanId, destinationType, note } = parsed.data;
    const amount = new Prisma.Decimal(parsed.data.amount);

    if (!amount.isFinite() || !amount.gt(0)) {
      return NextResponse.json(
        { error: "Disbursement amount must be greater than zero." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const lockedLoans = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Loan"
          WHERE "id" = ${loanId}
          FOR UPDATE
        `;

        if (lockedLoans.length !== 1) {
          return {
            error: "Loan record not found.",
            httpStatus: 404,
          } as const;
        }

        const loan = await tx.loan.findUnique({
          where: { id: loanId },
          select: {
            id: true,
            userId: true,
            asset: true,
            outstanding: true,
            status: true,
            user: {
              select: {
                id: true,
                name: true,
                isActive: true,
                isDemo: true,
              },
            },
          },
        });

        if (!loan) {
          return {
            error: "Loan record not found.",
            httpStatus: 404,
          } as const;
        }

        if (
          !loan.user.isActive ||
          loan.user.isDemo
        ) {
          return {
            error: "Inactive or demo members are not eligible for disbursements.",
            httpStatus: 403,
          } as const;
        }

        if (loan.status !== LoanStatus.ACTIVE) {
          return {
            error: "Only active loans can be disbursed.",
            httpStatus: 409,
          } as const;
        }

        if (loan.asset !== LoanAsset.INR && loan.asset !== LoanAsset.USDT) {
          return {
            error: "External disbursement is currently supported only for INR and USDT loans.",
            httpStatus: 400,
          } as const;
        }

        if (
          (loan.asset === LoanAsset.INR && destinationType !== "BANK") ||
          (loan.asset === LoanAsset.USDT && destinationType !== "USDT_WALLET")
        ) {
          return {
            error: "The selected destination does not match the loan asset.",
            httpStatus: 400,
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
            error: "Member loan wallet not found.",
            httpStatus: 404,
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
          throw new Error("Loan wallet could not be loaded.");
        }

        // Pending and processing disbursements reserve wallet funds.
        const reserved = await tx.loanDisbursement.aggregate({
          where: {
            userId: loan.userId,
            asset: loan.asset,
            status: {
              in: [
                LoanDisbursementStatus.PENDING,
                LoanDisbursementStatus.PROCESSING,
              ],
            },
          },
          _sum: { amount: true },
        });

        const reservedAmount =
          reserved._sum.amount ?? new Prisma.Decimal(0);

        const available = currentWallet.balance.sub(reservedAmount);

        if (amount.gt(available)) {
          return {
            error: "Disbursement exceeds the available loan wallet balance after pending reservations.",
            httpStatus: 409,
          } as const;
        }

        let destinationSnapshot: Prisma.InputJsonObject;
        let destinationLabel: string;

        if (destinationType === "BANK") {
          const bank = await tx.bankAccount.findUnique({
            where: { userId: loan.userId },
            select: {
              encryptedPayload: true,
              iv: true,
              authTag: true,
              accountLast4: true,
              encryptionVersion: true,
            },
          });

          if (!bank) {
            return {
              error: "Member has not registered a bank account.",
              httpStatus: 400,
            } as const;
          }

          // Preserve the already-encrypted bank details in the snapshot.
          // Never store decrypted account numbers in JSON.
          destinationSnapshot = {
            type: "BANK",
            encryptedPayload: bank.encryptedPayload,
            iv: bank.iv,
            authTag: bank.authTag,
            accountLast4: bank.accountLast4,
            encryptionVersion: bank.encryptionVersion,
          };

          destinationLabel = `Bank account ending ${bank.accountLast4}`;
        } else {
          const walletDetails = await tx.usdtWallet.findUnique({
            where: { userId: loan.userId },
            select: {
              address: true,
              network: true,
              isActive: true,
            },
          });

          if (!walletDetails || !walletDetails.isActive) {
            return {
              error: "Member does not have an active registered USDT wallet.",
              httpStatus: 400,
            } as const;
          }

          const network = walletDetails.network.trim().toUpperCase();

          if (!["BEP20", "POLYGON"].includes(network)) {
            return {
              error: "Member USDT wallet network is not supported for loan disbursement.",
              httpStatus: 400,
            } as const;
          }

          if (!/^0x[a-fA-F0-9]{40}$/.test(walletDetails.address)) {
            return {
              error: "Registered USDT wallet address is invalid.",
              httpStatus: 400,
            } as const;
          }

          destinationSnapshot = {
            type: "USDT_WALLET",
            address: walletDetails.address,
            network,
          };

          destinationLabel =
            `${network} wallet ${walletDetails.address.slice(0, 6)}...${walletDetails.address.slice(-4)}`;
        }

        const disbursement = await tx.loanDisbursement.create({
          data: {
            loanId: loan.id,
            userId: loan.userId,
            asset: loan.asset,
            amount,
            destinationType,
            destinationSnapshot,
            status: LoanDisbursementStatus.PENDING,
            adminNote: note || null,
          },
          select: {
            id: true,
            loanId: true,
            userId: true,
            asset: true,
            amount: true,
            destinationType: true,
            status: true,
            createdAt: true,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "LOAN_DISBURSEMENT_CREATED",
            entityType: "LoanDisbursement",
            entityId: disbursement.id,
            metadata: {
              loanId: loan.id,
              memberId: loan.userId,
              memberName: loan.user.name,
              asset: loan.asset,
              amount: amount.toString(),
              destinationType,
              destinationLabel,
              walletBalance: currentWallet.balance.toString(),
              reservedBefore: reservedAmount.toString(),
              availableAfterReservation: available.sub(amount).toString(),
              note: note || null,
            },
          },
        });

        return {
          disbursementId: disbursement.id,
          loanId: loan.id,
          member: {
            id: loan.user.id,
            name: loan.user.name,
          },
          asset: loan.asset,
          amount: disbursement.amount.toString(),
          destinationType,
          destinationLabel,
          status: disbursement.status,
          walletBalance: currentWallet.balance.toString(),
          outstanding: loan.outstanding.toString(),
          createdAt: disbursement.createdAt,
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

    return NextResponse.json(
      {
        success: true,
        message: "Disbursement created. Wallet funds are reserved but not yet debited. Complete the actual transfer before confirming completion.",
        disbursement: result,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Loan disbursement creation failed:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || error.code === "P2002")
    ) {
      return NextResponse.json(
        { error: "Concurrent transaction conflict. Refresh and retry." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Unable to create loan disbursement." },
      { status: 500 }
    );
  }
}
