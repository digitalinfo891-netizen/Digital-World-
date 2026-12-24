
import { NextResponse } from "next/server";
import {EntitlementSource,
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PRICE_INR_KEY = "LIFETIME_MEMBERSHIP_PRICE_INR";
const ENABLED_INR_KEY = "LIFETIME_MEMBERSHIP_ENABLED";
const USDT_RATE_KEY = "MEMBERSHIP_USDT_INR_RATE";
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

    if (method === "USDT") {
      const [paymentPermission, usdtSetting] = await Promise.all([
        prisma.user.findUnique({ where: { id: user.id }, select: { canPayWithUsdt: true } }),
        prisma.platformSetting.findUnique({ where: { key: ENABLED_USDT_KEY }, select: { value: true } }),
      ]);

      if (paymentPermission?.canPayWithUsdt !== true) {
        return NextResponse.json({ error: "USDT payments are not enabled for your account. Please contact the administrator." }, { status: 403 });
      }

      if (usdtSetting?.value !== true) {
        return NextResponse.json({ error: "USDT membership payments are currently disabled." }, { status: 403 });
      }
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
        OR: [
          {
            source: EntitlementSource.ADMIN,
            grantedById: { not: null },
          },
          {
            source: EntitlementSource.PAYMENT,
            payment: {
              is: {
                status: PaymentStatus.CONFIRMED,
                purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
              },
            },
          },
        ],
      },
      select: { id: true },
    });

    if (entitlement) {
      return NextResponse.json(
        { error: "Your lifetime access is already active." },
        { status: 409 },
      );
    }

    // Preserve any existing pending or under-review membership payment.
    // Its original amount and destination snapshot must remain unchanged.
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

    if (existing) {
      return NextResponse.json({
        payment: {
          id: existing.id,
          amount: existing.amount.toString(),
          currency: existing.currency,
          status: existing.status,
          method: existing.method,
          network: existing.network,
          destinationSnapshot: existing.destinationSnapshot,
        },
        message:
          "You already have a membership payment awaiting processing. Complete or wait for review of that payment.",
      });
    }

    // Load administrator-configured payment settings.
    const settings = await prisma.platformSetting.findMany({
      where: {
        key: {
          in: [
            PRICE_INR_KEY,
            ENABLED_INR_KEY,
            USDT_RATE_KEY,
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

      const configuredInrPrice = settingMap.get(PRICE_INR_KEY);
      const configuredUsdtRate = settingMap.get(USDT_RATE_KEY);

      if (!validPrice(configuredInrPrice)) {
        return NextResponse.json({ error: "INR membership pricing is not configured." }, { status: 503 });
      }

      if (!validPrice(configuredUsdtRate)) {
        return NextResponse.json({ error: "Membership USDT exchange rate is not configured." }, { status: 503 });
      }

      amount = Math.round((configuredInrPrice / configuredUsdtRate) * 1e8) / 1e8;
      if (!Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ error: "Calculated USDT membership amount is invalid." }, { status: 503 });
      }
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
          { error: "The selected USDT wallet destination is unavailable or invalid." },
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

    // Amount and destination are determined exclusively by server settings.
    const payment = await prisma.payment.create({
      data: {
        userId: user.id,
        purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
        method: paymentMethod,
        currency,
        network,
        status: PaymentStatus.PENDING,
        amount: amount.toFixed(currency === "USDT" ? 8 : 2),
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
    console.error("Membership payment creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create payment request." },
      { status: 500 },
    );
  }
}
