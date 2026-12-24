import { connection, NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PAYMENT_MODES = ["BANK", "UPI", "CASH"] as const;

async function requireAdmin() {
  const admin = await getCurrentUser();
  if (!admin) {
    return { error: NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  }
  if (admin.role !== UserRole.ADMIN && admin.role !== UserRole.SUPER_ADMIN) {
    return { error: NextResponse.json({ error: "Admin access required." }, { status: 403 }) };
  }
  return { admin };
}

export async function GET(request: Request) {
  await connection();

  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const userId = new URL(request.url).searchParams.get("userId")?.trim();
    if (!userId) {
      return NextResponse.json({ error: "User ID is required." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        username: true,
        creditWallet: {
          select: {
            id: true,
            balance: true,
            updatedAt: true,
            transactions: {
              orderBy: { createdAt: "desc" },
              take: 100,
              select: {
                id: true,
                type: true,
                amount: true,
                balanceBefore: true,
                balanceAfter: true,
                description: true,
                paymentMode: true,
                utrNumber: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const wallet = user.creditWallet;
    return NextResponse.json({
      user: { id: user.id, name: user.name, username: user.username },
      wallet: wallet
        ? {
            id: wallet.id,
            balance: wallet.balance.toString(),
            updatedAt: wallet.updatedAt,
            transactions: wallet.transactions.map((entry) => ({
              ...entry,
              amount: entry.amount.toString(),
              balanceBefore: entry.balanceBefore.toString(),
              balanceAfter: entry.balanceAfter.toString(),
            })),
          }
        : { id: null, balance: "0", updatedAt: null, transactions: [] },
    });
  } catch (error) {
    console.error("Admin credit wallet GET error:", error);
    return NextResponse.json({ error: "Unable to load Credit Wallet." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  await connection();

  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => null);
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const action = body?.action;
    const description =
      typeof body?.description === "string" ? body.description.trim().slice(0, 500) : "";
    const paymentMode =
      typeof body?.paymentMode === "string" ? body.paymentMode.toUpperCase() : "";
    const utrNumber =
      typeof body?.utrNumber === "string" ? body.utrNumber.trim().slice(0, 120) : "";

    if (!userId || !["DEBIT", "REPAYMENT"].includes(action)) {
      return NextResponse.json({ error: "User and transaction type are required." }, { status: 400 });
    }

    const amountText = String(body?.amount ?? "").trim();
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amountText)) {
      return NextResponse.json({ error: "Enter a valid amount with up to 2 decimal places." }, { status: 400 });
    }

    const enteredAmount = new Prisma.Decimal(amountText);
    if (!enteredAmount.isFinite() || enteredAmount.lte(0)) {
      return NextResponse.json({ error: "Amount must be greater than zero." }, { status: 400 });
    }
    if (!description) {
      return NextResponse.json({ error: "Please enter a reason or description." }, { status: 400 });
    }

    if (action === "REPAYMENT") {
      if (!PAYMENT_MODES.includes(paymentMode as (typeof PAYMENT_MODES)[number])) {
        return NextResponse.json({ error: "Select Bank, UPI or Cash as the repayment mode." }, { status: 400 });
      }
      if ((paymentMode === "BANK" || paymentMode === "UPI") && !utrNumber) {
        return NextResponse.json({ error: "UTR number is required for Bank and UPI repayments." }, { status: 400 });
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const lockedUsers = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE
      `;
      if (lockedUsers.length === 0) throw new Error("USER_NOT_FOUND");

      const wallet = await tx.creditWallet.upsert({
        where: { userId },
        create: { userId, balance: new Prisma.Decimal(0) },
        update: {},
        select: { id: true },
      });

      await tx.$queryRaw`
        SELECT "id" FROM "CreditWallet" WHERE "id" = ${wallet.id} FOR UPDATE
      `;

      const currentWallet = await tx.creditWallet.findUniqueOrThrow({
        where: { id: wallet.id },
        select: { balance: true },
      });

      const before = currentWallet.balance;
      const signedAmount =
        action === "DEBIT" ? enteredAmount.negated() : enteredAmount;

      if (action === "REPAYMENT") {
        if (before.gte(0)) {
          throw new Error("NO_OUTSTANDING_DEBIT");
        }
        if (enteredAmount.gt(before.abs())) {
          throw new Error("REPAYMENT_EXCEEDS_OUTSTANDING");
        }
      }

      if (action === "DEBIT" && enteredAmount.gt(before)) {
        throw new Error("INSUFFICIENT_CREDIT_BALANCE");
      }

      const after = before.plus(signedAmount);
      const type = action === "DEBIT" ? "ADMIN_DEBIT" : "REPAYMENT";
      const transaction = await tx.creditTransaction.create({
        data: {
          userId,
          walletId: wallet.id,
          type,
          amount: signedAmount,
          balanceBefore: before,
          balanceAfter: after,
          description,
          paymentMode: action === "REPAYMENT" ? paymentMode : null,
          utrNumber: action === "REPAYMENT" && utrNumber ? utrNumber : null,
        },
        select: {
          id: true,
          type: true,
          amount: true,
          balanceBefore: true,
          balanceAfter: true,
          description: true,
          paymentMode: true,
          utrNumber: true,
          createdAt: true,
        },
      });

      await tx.creditWallet.update({
        where: { id: wallet.id },
        data: { balance: after },
      });

      await tx.auditLog.create({
        data: {
          actorId: auth.admin.id,
          action: action === "DEBIT" ? "CREDIT_WALLET_ADMIN_DEBIT" : "CREDIT_WALLET_REPAYMENT_RECORDED",
          entityType: "CreditTransaction",
          entityId: transaction.id,
          metadata: {
            userId,
            amount: signedAmount.toString(),
            balanceBefore: before.toString(),
            balanceAfter: after.toString(),
            description,
            paymentMode: action === "REPAYMENT" ? paymentMode : null,
            utrNumber: action === "REPAYMENT" && utrNumber ? utrNumber : null,
          },
        },
      });

      return {
        transaction: {
          ...transaction,
          amount: transaction.amount.toString(),
          balanceBefore: transaction.balanceBefore.toString(),
          balanceAfter: transaction.balanceAfter.toString(),
        },
        balance: after.toString(),
      };
    }, { maxWait: 10000, timeout: 30000 });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "USER_NOT_FOUND") {
        return NextResponse.json({ error: "User not found." }, { status: 404 });
      }
      if (error.message === "INSUFFICIENT_CREDIT_BALANCE") {
        return NextResponse.json({ error: "Insufficient Credit Wallet balance. Debit cannot exceed the available balance." }, { status: 409 });
      }
      if (error.message === "NO_OUTSTANDING_DEBIT") {
        return NextResponse.json({ error: "This user has no outstanding debit to repay." }, { status: 400 });
      }
      if (error.message === "REPAYMENT_EXCEEDS_OUTSTANDING") {
        return NextResponse.json({ error: "Repayment cannot exceed the outstanding debit balance." }, { status: 400 });
      }
    }
    console.error("Admin credit wallet POST error:", error);
    return NextResponse.json({ error: "Unable to save Credit Wallet entry." }, { status: 500 });
  }
}
