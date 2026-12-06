
import {
  BinaryTokenType,
  LoanAsset,
  LoanRepaymentMethod,
  LoanRepaymentStatus,
  LoanStatus,
  Prisma,
  UserRole,
} from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const DESTINATIONS_KEY = "PAYMENT_DESTINATIONS";
const LOAN_USDT_INR_RATE_KEY = "LOAN_USDT_INR_RATE";
const DEFAULT_USDT_INR_RATE = new Prisma.Decimal(100);

const UTR_REGEX = /^\d{12}$/;
const EVM_TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;
const AMOUNT_REGEX = /^\d{1,16}(\.\d{1,8})?$/;

type Destination = {
  id: string;
  label: string;
  enabled: boolean;
  imageUrl?: string;
  upiId?: string;
  payeeName?: string;
  address?: string;
};

type DestinationConfig = {
  qr: Destination[];
  upi: Destination[];
  bep20: Destination[];
  polygon: Destination[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDestinations(value: unknown): DestinationConfig {
  const empty: DestinationConfig = {
    qr: [],
    upi: [],
    bep20: [],
    polygon: [],
  };

  if (!isRecord(value)) return empty;

  const parseList = (input: unknown): Destination[] => {
    if (!Array.isArray(input)) return [];

    return input.filter((item): item is Destination => {
      if (!isRecord(item)) return false;

      return (
        typeof item.id === "string" &&
        typeof item.label === "string" &&
        typeof item.enabled === "boolean"
      );
    });
  };

  return {
    qr: parseList(value.qr),
    upi: parseList(value.upi),
    bep20: parseList(value.bep20),
    polygon: parseList(value.polygon),
  };
}

function validCloudinaryProof(value: unknown): value is string {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "res.cloudinary.com" &&
      url.pathname.includes("/digital-world/loan-repayment-proofs/")
    );
  } catch {
    return false;
  }
}

function validPositiveDecimal(value: unknown): value is string {
  if (typeof value !== "string" || !AMOUNT_REGEX.test(value)) {
    return false;
  }

  try {
    return new Prisma.Decimal(value).greaterThan(0);
  } catch {
    return false;
  }
}

function validPositiveRate(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= 100000000
  );
}

function getTokenType(asset: LoanAsset): BinaryTokenType | null {
  if (asset === LoanAsset.SMO) return BinaryTokenType.SMO;
  if (asset === LoanAsset.SST) return BinaryTokenType.SST;
  if (asset === LoanAsset.SMM) return BinaryTokenType.SMM;
  return null;
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    if (user.isDemo || user.role !== UserRole.LEARNER) {
      return NextResponse.json(
        { error: "Only eligible non-demo members can submit loan repayments." },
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

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Invalid repayment request." },
        { status: 400 },
      );
    }

    const loanId =
      typeof body.loanId === "string" ? body.loanId.trim() : "";

    const method = body.method;
    const destinationId =
      typeof body.destinationId === "string"
        ? body.destinationId.trim()
        : "";

    const network =
      typeof body.network === "string" ? body.network.trim() : "";

    const paymentAmount = body.paymentAmount;
    const transactionRef =
      typeof body.transactionRef === "string"
        ? body.transactionRef.trim()
        : "";

    const payerReference =
      typeof body.payerReference === "string"
        ? body.payerReference.trim()
        : "";

    const proofUrl = body.proofUrl;

    if (!loanId || loanId.length > 100) {
      return NextResponse.json(
        { error: "Select a valid loan." },
        { status: 400 },
      );
    }

    if (
      method !== LoanRepaymentMethod.QR &&
      method !== LoanRepaymentMethod.UPI &&
      method !== LoanRepaymentMethod.USDT
    ) {
      return NextResponse.json(
        { error: "Select QR, UPI or USDT as the payment method." },
        { status: 400 },
      );
    }

    if (!destinationId || destinationId.length > 100) {
      return NextResponse.json(
        { error: "Select a valid payment destination." },
        { status: 400 },
      );
    }

    if (!validPositiveDecimal(paymentAmount)) {
      return NextResponse.json(
        { error: "Enter a valid positive payment amount with up to 8 decimal places." },
        { status: 400 },
      );
    }

    if (!transactionRef || transactionRef.length > 200) {
      return NextResponse.json(
        { error: "Enter a valid transaction reference." },
        { status: 400 },
      );
    }

    if (payerReference.length > 200) {
      return NextResponse.json(
        { error: "Payer reference is too long." },
        { status: 400 },
      );
    }

    if (!validCloudinaryProof(proofUrl)) {
      return NextResponse.json(
        { error: "Upload a valid loan repayment proof image first." },
        { status: 400 },
      );
    }

    if (
      (method === LoanRepaymentMethod.QR ||
        method === LoanRepaymentMethod.UPI) &&
      network
    ) {
      return NextResponse.json(
        { error: "QR and UPI payments do not use a blockchain network." },
        { status: 400 },
      );
    }

    if (method === LoanRepaymentMethod.USDT) {
      if (network !== "BEP20" && network !== "POLYGON") {
        return NextResponse.json(
          { error: "Only BEP20 and Polygon networks are supported." },
          { status: 400 },
        );
      }

      if (!EVM_TX_HASH_REGEX.test(transactionRef)) {
        return NextResponse.json(
          { error: "Enter a valid EVM transaction hash." },
          { status: 400 },
        );
      }
    } else if (!UTR_REGEX.test(transactionRef)) {
      return NextResponse.json(
        { error: "Enter a valid 12-digit UTR number." },
        { status: 400 },
      );
    }

    const loan = await prisma.loan.findFirst({
      where: {
        id: loanId,
        userId: user.id,
        status: LoanStatus.ACTIVE,
      },
      select: {
        id: true,
        asset: true,
        outstanding: true,
      },
    });

    if (!loan || loan.outstanding.lessThanOrEqualTo(0)) {
      return NextResponse.json(
        { error: "Active loan not found or no outstanding balance remains." },
        { status: 404 },
      );
    }

    const settings = await prisma.platformSetting.findMany({
      where: {
        key: {
          in: [DESTINATIONS_KEY, LOAN_USDT_INR_RATE_KEY],
        },
      },
      select: {
        key: true,
        value: true,
      },
    });

    const settingMap = new Map(
      settings.map((setting) => [setting.key, setting.value]),
    );

    const destinations = parseDestinations(
      settingMap.get(DESTINATIONS_KEY),
    );

    let currency: "INR" | "USDT";
    let selectedDestination: Destination | undefined;
    let destinationSnapshot: Record<string, string>;
    let savedNetwork: string | null = null;

    if (
      method === LoanRepaymentMethod.QR ||
      method === LoanRepaymentMethod.UPI
    ) {
      currency = "INR";

      const list =
        method === LoanRepaymentMethod.QR
          ? destinations.qr
          : destinations.upi;

      selectedDestination = list.find(
        (item) => item.id === destinationId && item.enabled,
      );

      if (!selectedDestination) {
        return NextResponse.json(
          { error: "The selected payment destination is unavailable." },
          { status: 400 },
        );
      }

      if (method === LoanRepaymentMethod.QR) {
        if (typeof selectedDestination.imageUrl !== "string") {
          return NextResponse.json(
            { error: "The selected QR destination is not configured correctly." },
            { status: 503 },
          );
        }

        try {
          const url = new URL(selectedDestination.imageUrl);
          if (
            url.protocol !== "https:" ||
            url.hostname !== "res.cloudinary.com"
          ) {
            throw new Error("Invalid QR URL.");
          }
        } catch {
          return NextResponse.json(
            { error: "The selected QR destination is invalid." },
            { status: 503 },
          );
        }

        destinationSnapshot = {
          id: selectedDestination.id,
          label: selectedDestination.label,
          imageUrl: selectedDestination.imageUrl,
        };
      } else {
        if (
          typeof selectedDestination.upiId !== "string" ||
          !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,64}$/.test(
            selectedDestination.upiId,
          ) ||
          typeof selectedDestination.payeeName !== "string" ||
          !selectedDestination.payeeName.trim()
        ) {
          return NextResponse.json(
            { error: "The selected UPI destination is not configured correctly." },
            { status: 503 },
          );
        }

        destinationSnapshot = {
          id: selectedDestination.id,
          label: selectedDestination.label,
          upiId: selectedDestination.upiId,
          payeeName: selectedDestination.payeeName,
        };
      }
    } else {
      currency = "USDT";
      savedNetwork = network;

      const list =
        network === "BEP20"
          ? destinations.bep20
          : destinations.polygon;

      selectedDestination = list.find(
        (item) => item.id === destinationId && item.enabled,
      );

      if (
        !selectedDestination ||
        typeof selectedDestination.address !== "string" ||
        !/^0x[a-fA-F0-9]{40}$/.test(selectedDestination.address)
      ) {
        return NextResponse.json(
          { error: "The selected USDT destination is unavailable or invalid." },
          { status: 400 },
        );
      }

      destinationSnapshot = {
        id: selectedDestination.id,
        label: selectedDestination.label,
        address: selectedDestination.address,
        network,
      };
    }

    const configuredUsdtRate = settingMap.get(
      LOAN_USDT_INR_RATE_KEY,
    );

    const usdtInrRate = new Prisma.Decimal(
      validPositiveRate(configuredUsdtRate)
        ? configuredUsdtRate
        : DEFAULT_USDT_INR_RATE,
    );

    let assetInrRate: Prisma.Decimal;

    if (loan.asset === LoanAsset.INR) {
      assetInrRate = new Prisma.Decimal(1);
    } else if (loan.asset === LoanAsset.USDT) {
      assetInrRate = usdtInrRate;
    } else {
      const tokenType = getTokenType(loan.asset);

      if (!tokenType) {
        return NextResponse.json(
          { error: "Unsupported loan asset." },
          { status: 400 },
        );
      }

      const tokenRate = await prisma.binaryTokenRate.findUnique({
        where: { tokenType },
        select: {
          rateInr: true,
          conversionEnabled: true,
        },
      });

      if (
        !tokenRate ||
        !tokenRate.conversionEnabled ||
        !tokenRate.rateInr ||
        tokenRate.rateInr.lessThanOrEqualTo(0)
      ) {
        return NextResponse.json(
          { error: "Conversion for this loan asset is not configured or enabled. Please contact an administrator." },
          { status: 503 },
        );
      }

      assetInrRate = tokenRate.rateInr;
    }

    const amount = new Prisma.Decimal(paymentAmount);

    const paymentInrRate =
      currency === "INR"
        ? new Prisma.Decimal(1)
        : usdtInrRate;

    const paymentInrAmount = amount.mul(paymentInrRate);

    const loanAmount = paymentInrAmount
      .div(assetInrRate)
      .toDecimalPlaces(8, Prisma.Decimal.ROUND_DOWN);

    if (loanAmount.lessThanOrEqualTo(0)) {
      return NextResponse.json(
        { error: "The payment amount is too small to repay this loan." },
        { status: 400 },
      );
    }

    if (loanAmount.greaterThan(loan.outstanding)) {
      return NextResponse.json(
        {
          error: "The converted repayment amount exceeds the current outstanding loan balance.",
          outstanding: loan.outstanding.toString(),
          convertedLoanAmount: loanAmount.toString(),
          asset: loan.asset,
        },
        { status: 400 },
      );
    }

    const repayment = await prisma.$transaction(
      async (tx) => {
        const created = await tx.loanRepayment.create({
          data: {
            loanId: loan.id,
            userId: user.id,
            method,
            status: LoanRepaymentStatus.UNDER_REVIEW,
            paymentAmount: amount,
            paymentCurrency: currency,
            loanAmount,
            usdtInrRateSnapshot: usdtInrRate,
            assetInrRateSnapshot: assetInrRate,
            network: savedNetwork,
            transactionRef,
            destinationSnapshot:
              destinationSnapshot as Prisma.InputJsonValue,
            proofUrl,
            payerReference: payerReference || null,
          },
          select: {
            id: true,
            loanId: true,
            method: true,
            status: true,
            paymentAmount: true,
            paymentCurrency: true,
            loanAmount: true,
            usdtInrRateSnapshot: true,
            assetInrRateSnapshot: true,
            network: true,
            createdAt: true,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: "LOAN_EXTERNAL_REPAYMENT_SUBMITTED",
            entityType: "LoanRepayment",
            entityId: created.id,
            metadata: {
              loanId: loan.id,
              asset: loan.asset,
              paymentAmount: amount.toString(),
              paymentCurrency: currency,
              loanAmount: loanAmount.toString(),
              transactionRef,
              method,
              network: savedNetwork,
            },
          },
        });

        return created;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10000,
        timeout: 15000,
      },
    );

    return NextResponse.json(
      {
        repayment: {
          ...repayment,
          paymentAmount: repayment.paymentAmount.toString(),
          loanAmount: repayment.loanAmount.toString(),
          usdtInrRateSnapshot:
            repayment.usdtInrRateSnapshot?.toString() ?? null,
          assetInrRateSnapshot:
            repayment.assetInrRateSnapshot?.toString() ?? null,
        },
        message:
          "External repayment submitted successfully. Your loan balance will change only after administrator verification.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "That transaction reference has already been submitted." },
        { status: 409 },
      );
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "The repayment data changed during submission. Please try again." },
        { status: 409 },
      );
    }

    console.error("External loan repayment submission failed:", error);

    return NextResponse.json(
      { error: "Unable to submit external loan repayment." },
      { status: 500 },
    );
  }
}
