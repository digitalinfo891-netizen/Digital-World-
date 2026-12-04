import { NextResponse } from "next/server";
import {
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PRICE_INR_KEY = "LIFETIME_MEMBERSHIP_PRICE_INR";
const ENABLED_INR_KEY = "LIFETIME_MEMBERSHIP_ENABLED";
const PRICE_USDT_KEY = "LIFETIME_MEMBERSHIP_PRICE_USDT";
const ENABLED_USDT_KEY = "LIFETIME_MEMBERSHIP_USDT_ENABLED";
const DESTINATIONS_KEY = "PAYMENT_DESTINATIONS";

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

function validPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0
  );
}

function validQrUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "res.cloudinary.com"
    );
  } catch {
    return false;
  }
}

function validEvmAddress(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^0x[a-fA-F0-9]{40}$/.test(value)
  );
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

    // Demo accounts must never create real payment requests.
    if (user.isDemo) {
      return NextResponse.json(
        { error: "Demo accounts cannot make membership payments." },
        { status: 403 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Invalid payment request." },
        { status: 400 },
      );
    }

    const method = body.method;
    const destinationId = body.destinationId;
    const requestedNetwork = body.network;
    const replacePaymentId = body.replacePaymentId;

    if (
      method !== "QR" &&
      method !== "UPI" &&
      method !== "USDT"
    ) {
      return NextResponse.json(
        { error: "Select a valid payment method." },
        { status: 400 },
      );
    }

    if (
      typeof destinationId !== "string" ||
      destinationId.length < 1 ||
      destinationId.length > 100
    ) {
      return NextResponse.json(
        { error: "Select a valid payment destination." },
        { status: 400 },
      );
    }

    // Check confirmed lifetime membership access.
    const entitlement = await prisma.entitlement.findFirst({
      where: {
        userId: user.id,
        revokedAt: null,
        payment: {
          is: {
            status: PaymentStatus.CONFIRMED,
            purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
          },
        },
      },
      select: { id: true },
    });

    if (entitlement) {
      return NextResponse.json(
        { error: "Your lifetime access is already active." },
        { status: 409 },
      );
    }

    // Under-review payments are locked. Only the exact pending payment
    // supplied by the member may be replaced.
    const existing = await prisma.payment.findFirst({
      where: {
        userId: user.id,
        purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
        status: {
          in: [
            PaymentStatus.PENDING,
            PaymentStatus.UNDER_REVIEW,
          ],
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (existing?.status === PaymentStatus.UNDER_REVIEW) {
      return NextResponse.json(
        {
          error: "Your payment is under review and cannot be replaced.",
          payment: {
            id: existing.id,
            amount: existing.amount.toString(),
            currency: existing.currency,
            status: existing.status,
            method: existing.method,
            network: existing.network,
            destinationSnapshot: existing.destinationSnapshot,
          },
        },
        { status: 409 },
      );
    }

    if (existing?.status === PaymentStatus.PENDING) {
      if (
        typeof replacePaymentId !== "string" ||
        replacePaymentId !== existing.id
      ) {
        return NextResponse.json(
          {
            error:
              "You already have a pending payment. Choose Change Payment Method to replace it.",
            payment: {
              id: existing.id,
              amount: existing.amount.toString(),
              currency: existing.currency,
              status: existing.status,
              method: existing.method,
              network: existing.network,
              destinationSnapshot: existing.destinationSnapshot,
            },
          },
          { status: 409 },
        );
      }
    } else if (replacePaymentId !== undefined) {
      return NextResponse.json(
        {
          error:
            "The payment to replace is no longer pending. Refresh and try again.",
        },
        { status: 409 },
      );
    }

    // Load administrator-configured payment settings.
    const settings = await prisma.platformSetting.findMany({
      where: {
        key: {
          in: [
            PRICE_INR_KEY,
            ENABLED_INR_KEY,
            PRICE_USDT_KEY,
            ENABLED_USDT_KEY,
            DESTINATIONS_KEY,
          ],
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

    let currency: string;
    let amount: number;
    let network: string | null = null;
    let selectedDestination: Destination | undefined;
    let destinationSnapshot: Record<string, string>;

    if (method === "QR" || method === "UPI") {
      if (settingMap.get(ENABLED_INR_KEY) !== true) {
        return NextResponse.json(
          { error: "INR membership payments are currently disabled." },
          { status: 403 },
        );
      }

      const configuredPrice = settingMap.get(PRICE_INR_KEY);

      if (!validPrice(configuredPrice)) {
        return NextResponse.json(
          { error: "INR membership pricing is not configured." },
          { status: 503 },
        );
      }

      amount = configuredPrice;
      currency = "INR";

      const list =
        method === "QR" ? destinations.qr : destinations.upi;

      selectedDestination = list.find(
        (item) => item.id === destinationId && item.enabled,
      );

      if (!selectedDestination) {
        return NextResponse.json(
          { error: "The selected payment destination is unavailable." },
          { status: 400 },
        );
      }

      if (method === "QR") {
        if (!validQrUrl(selectedDestination.imageUrl)) {
          return NextResponse.json(
            { error: "The selected QR code is not configured correctly." },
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
          !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(
            selectedDestination.upiId,
          ) ||
          typeof selectedDestination.payeeName !== "string" ||
          !selectedDestination.payeeName.trim()
        ) {
          return NextResponse.json(
            {
              error:
                "The selected UPI destination is not configured correctly.",
            },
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
      if (requestedNetwork !== "BEP20" && requestedNetwork !== "POLYGON") {
        return NextResponse.json(
          { error: "Only BEP20 and Polygon networks are supported." },
          { status: 400 },
        );
      }

      if (settingMap.get(ENABLED_USDT_KEY) !== true) {
        return NextResponse.json(
          { error: "USDT membership payments are currently disabled." },
          { status: 403 },
        );
      }

      const configuredPrice = settingMap.get(PRICE_USDT_KEY);

      if (!validPrice(configuredPrice)) {
        return NextResponse.json(
          { error: "USDT membership pricing is not configured." },
          { status: 503 },
        );
      }

      amount = configuredPrice;
      currency = "USDT";
      network = requestedNetwork;

      const list =
        network === "BEP20"
          ? destinations.bep20
          : destinations.polygon;

      selectedDestination = list.find(
        (item) => item.id === destinationId && item.enabled,
      );

      if (
        !selectedDestination ||
        !validEvmAddress(selectedDestination.address)
      ) {
        return NextResponse.json(
          {
            error:
              "The selected USDT wallet destination is unavailable or invalid.",
          },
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

    const paymentMethod =
      method === "QR"
        ? PaymentMethod.QR
        : method === "UPI"
          ? PaymentMethod.UPI
          : PaymentMethod.USDT;

    // Cancellation and replacement creation are atomic. If the old request
    // has entered review, the conditional update fails and no new payment
    // is created. A serializable transaction also prevents duplicate
    // first-time pending requests from concurrent submissions.
    const payment = await prisma.$transaction(
      async (tx) => {



const underReviewPayment = await tx.payment.findFirst({
  where: {
    userId: user.id,
    purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
    status: PaymentStatus.UNDER_REVIEW,
  },
  select: { id: true },
});

if (underReviewPayment) {
  return null;
}


        if (typeof replacePaymentId === "string") {
          const cancelled = await tx.payment.updateMany({
            where: {
              id: replacePaymentId,
              userId: user.id,
              purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
              status: PaymentStatus.PENDING,
            },
            data: {
              status: PaymentStatus.CANCELLED,
            },
          });

          if (cancelled.count !== 1) {
            return null;
          }
        } else {
          const activePayment = await tx.payment.findFirst({
            where: {
              userId: user.id,
              purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
              status: {
                in: [
                  PaymentStatus.PENDING,
                  PaymentStatus.UNDER_REVIEW,
                ],
              },
            },
            select: { id: true },
          });

          if (activePayment) {
            return null;
          }
        }

        return tx.payment.create({
          data: {
            userId: user.id,
            purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
            method: paymentMethod,
            currency,
            network,
            status: PaymentStatus.PENDING,
            amount: amount.toFixed(2),
            destinationSnapshot:
              destinationSnapshot as Prisma.InputJsonValue,
          },
          select: {
            id: true,
            amount: true,
            currency: true,
            status: true,
            method: true,
            network: true,
            destinationSnapshot: true,
            createdAt: true,
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    if (!payment) {
      return NextResponse.json(
        {
          error:
            "Your previous payment changed or another payment request was created. Refresh the page and try again.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        payment: {
          ...payment,
          amount: payment.amount.toString(),
        },
        message:
          "Payment request created. Transfer only to the selected destination and submit the required transaction reference.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        {
          error:
            "A payment update happened at the same time. Refresh the page and try again.",
        },
        { status: 409 },
      );
    }

    console.error("Membership payment creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create payment request." },
      { status: 500 },
    );
  }
}
