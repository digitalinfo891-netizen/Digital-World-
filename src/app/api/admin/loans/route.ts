
import { connection, NextResponse } from "next/server";
import {
  LoanAsset,
  LoanStatus,
  Prisma,
  UserRole,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


function decimal(value: Prisma.Decimal | null | undefined) {
  return value?.toString() ?? null;
}

export async function GET(request: Request) {
  await connection();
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
        { error: "Demo administrators cannot access real loan records." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);

    const page = Math.max(
      1,
      Math.min(100000, Number(searchParams.get("page")) || 1)
    );

    const limit = Math.max(
      1,
      Math.min(100, Number(searchParams.get("limit")) || 20)
    );

    const search = searchParams.get("search")?.trim().slice(0, 100) ?? "";
    const assetParam = searchParams.get("asset");
    const statusParam = searchParams.get("status");

    if (
      assetParam &&
      !Object.values(LoanAsset).includes(assetParam as LoanAsset)
    ) {
      return NextResponse.json(
        { error: "Invalid loan asset filter." },
        { status: 400 }
      );
    }

    if (
      statusParam &&
      !Object.values(LoanStatus).includes(statusParam as LoanStatus)
    ) {
      return NextResponse.json(
        { error: "Invalid loan status filter." },
        { status: 400 }
      );
    }

    const where: Prisma.LoanWhereInput = {
      ...(assetParam ? { asset: assetParam as LoanAsset } : {}),
      ...(statusParam ? { status: statusParam as LoanStatus } : {}),
      ...(search
        ? {
            user: {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { username: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
                { phoneE164: { contains: search, mode: "insensitive" } },
                { id: { contains: search, mode: "insensitive" } },
              ],
            },
          }
        : {}),
    };

    const [loans, total, walletBalances, summary] = await Promise.all([
      prisma.loan.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          userId: true,
          createdById: true,
          asset: true,
          principal: true,
          outstanding: true,
          status: true,
          notes: true,
          createdAt: true,
          updatedAt: true,

          user: {
            select: {
              id: true,
              name: true,
              username: true,
              email: true,
              phoneE164: true,
              isActive: true,
              isDemo: true,
            },
          },

          createdBy: {
            select: {
              id: true,
              name: true,
            },
          },

          repayments: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              method: true,
              status: true,
              paymentAmount: true,
              paymentCurrency: true,
              loanAmount: true,
              usdtInrRateSnapshot: true,
              assetInrRateSnapshot: true,
              network: true,
              transactionRef: true,
              proofUrl: true,
              payerReference: true,
              adminNote: true,
              reviewedAt: true,
              createdAt: true,
              updatedAt: true,
              reviewedBy: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },

          disbursements: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              asset: true,
              amount: true,
              destinationType: true,
              transactionRef: true,
              status: true,
              adminNote: true,
              processedAt: true,
              createdAt: true,
              updatedAt: true,
              processedBy: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },

          transactions: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              type: true,
              amount: true,
              walletBalanceBefore: true,
              walletBalanceAfter: true,
              outstandingBefore: true,
              outstandingAfter: true,
              reference: true,
              note: true,
              createdAt: true,
              actor: {
                select: {
                  id: true,
                  name: true,
                },
              },
              wallet: {
                select: {
                  id: true,
                  asset: true,
                },
              },
            },
          },
        },
      }),

      prisma.loan.count({ where }),

      prisma.loanWallet.findMany({
        where: search
          ? {
              user: {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { username: { contains: search, mode: "insensitive" } },
                  { email: { contains: search, mode: "insensitive" } },
                  { phoneE164: { contains: search, mode: "insensitive" } },
                  { id: { contains: search, mode: "insensitive" } },
                ],
              },
            }
          : {},
        select: {
          id: true,
          userId: true,
          asset: true,
          balance: true,
          updatedAt: true,
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: [{ userId: "asc" }, { asset: "asc" }],
      }),

      prisma.loan.aggregate({
        where,
        _count: { id: true },
        _sum: {
          principal: true,
          outstanding: true,
        },
      }),
    ]);

    const loanIds = loans.map((loan) => loan.id);
    const repaymentIds = loans.flatMap((loan) =>
      loan.repayments.map((repayment) => repayment.id)
    );
    const disbursementIds = loans.flatMap((loan) =>
      loan.disbursements.map((disbursement) => disbursement.id)
    );

    const auditLogs =
      loanIds.length > 0
        ? await prisma.auditLog.findMany({
            where: {
              OR: [
                { entityType: "Loan", entityId: { in: loanIds } },
                {
                  entityType: "LoanRepayment",
                  entityId: { in: repaymentIds },
                },
                {
                  entityType: "LoanDisbursement",
                  entityId: { in: disbursementIds },
                },
              ],
            },
            select: {
              id: true,
              actorId: true,
              action: true,
              entityType: true,
              entityId: true,
              metadata: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          })
        : [];

    const formattedLoans = loans.map((loan) => ({
      id: loan.id,
      userId: loan.userId,
      asset: loan.asset,
      principal: decimal(loan.principal),
      outstanding: decimal(loan.outstanding),
      status: loan.status,
      notes: loan.notes,
      createdAt: loan.createdAt,
      updatedAt: loan.updatedAt,

      member: loan.user,
      createdBy: loan.createdBy,

      repayments: loan.repayments.map((repayment) => ({
        ...repayment,
        paymentAmount: decimal(repayment.paymentAmount),
        loanAmount: decimal(repayment.loanAmount),
        usdtInrRateSnapshot: decimal(repayment.usdtInrRateSnapshot),
        assetInrRateSnapshot: decimal(repayment.assetInrRateSnapshot),
      })),

      disbursements: loan.disbursements.map((disbursement) => ({
        ...disbursement,
        amount: decimal(disbursement.amount),
      })),

      transactions: loan.transactions.map((transaction) => ({
        ...transaction,
        amount: decimal(transaction.amount),
        walletBalanceBefore: decimal(transaction.walletBalanceBefore),
        walletBalanceAfter: decimal(transaction.walletBalanceAfter),
        outstandingBefore: decimal(transaction.outstandingBefore),
        outstandingAfter: decimal(transaction.outstandingAfter),
      })),

      auditHistory: auditLogs.filter(
        (log) =>
          (log.entityType === "Loan" && log.entityId === loan.id) ||
          (log.entityType === "LoanRepayment" &&
            loan.repayments.some((item) => item.id === log.entityId)) ||
          (log.entityType === "LoanDisbursement" &&
            loan.disbursements.some((item) => item.id === log.entityId))
      ),
    }));

    return NextResponse.json({
      success: true,
      filters: {
        search,
        asset: assetParam ?? null,
        status: statusParam ?? null,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      summary: {
        loanCount: summary._count.id,
        totalPrincipal: decimal(summary._sum.principal) ?? "0",
        totalOutstanding: decimal(summary._sum.outstanding) ?? "0",
      },
      loans: formattedLoans,
      walletBalances: walletBalances.map((wallet) => ({
        ...wallet,
        balance: decimal(wallet.balance),
      })),
    });
  } catch (error) {
    console.error("Admin loan listing failed:", error);

    return NextResponse.json(
      { error: "Unable to load loan records." },
      { status: 500 }
    );
  }
}
