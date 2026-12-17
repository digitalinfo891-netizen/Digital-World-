
import { BinaryTokenType, Prisma, UserRole } from "@prisma/client";
import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


const DESTINATIONS_KEY = "PAYMENT_DESTINATIONS";
const LOAN_USDT_INR_RATE_KEY = "LOAN_USDT_INR_RATE";
const DEFAULT_USDT_INR_RATE = new Prisma.Decimal(100);

type Destination = {
  id: string;
  label: string;
  enabled: boolean;
  imageUrl?: string;
  upiId?: string;
  payeeName?: string;
  address?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validPositiveRate(value: unknown): boolean {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= 100000000
  );
}

function parseDestinations(value: unknown) {
  const result = {
    qr: [] as Destination[],
    upi: [] as Destination[],
    bep20: [] as Destination[],
    polygon: [] as Destination[],
  };

  if (!isRecord(value)) return result;

  const parseList = (
    input: unknown,
    type: "qr" | "upi" | "bep20" | "polygon",
  ): Destination[] => {
    if (!Array.isArray(input)) return [];

    return input.filter((item): item is Destination => {
      if (!isRecord(item)) return false;

      if (
        typeof item.id !== "string" ||
        !item.id.trim() ||
        typeof item.label !== "string" ||
        !item.label.trim() ||
        item.enabled !== true
      ) {
        return false;
      }

      if (type === "qr") {
        if (typeof item.imageUrl !== "string") return false;

        try {
          const url = new URL(item.imageUrl);
          return (
            url.protocol === "https:" &&
            url.hostname === "res.cloudinary.com"
          );
        } catch {
          return false;
        }
      }

      if (type === "upi") {
        return (
          typeof item.upiId === "string" &&
          /^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,64}$/.test(item.upiId) &&
          typeof item.payeeName === "string" &&
          !!item.payeeName.trim()
        );
      }

      return (
        typeof item.address === "string" &&
        /^0x[a-fA-F0-9]{40}$/.test(item.address)
      );
    }).map((item) => {
      const destination: Destination = {
        id: item.id,
        label: item.label,
        enabled: true,
      };

      if (type === "qr") destination.imageUrl = item.imageUrl as string;

      if (type === "upi") {
        destination.upiId = item.upiId as string;
        destination.payeeName = item.payeeName as string;
      }

      if (type === "bep20" || type === "polygon") {
        destination.address = item.address as string;
      }

      return destination;
    });
  };

  result.qr = parseList(value.qr, "qr");
  result.upi = parseList(value.upi, "upi");
  result.bep20 = parseList(value.bep20, "bep20");
  result.polygon = parseList(value.polygon, "polygon");

  return result;
}

export async function GET() {
  await connection();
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
        { error: "Loan repayment destinations are available only to eligible non-demo members." },
        { status: 403 },
      );
    }

    const [settings, tokenRates] = await Promise.all([
      prisma.platformSetting.findMany({
        where: {
          key: {
            in: [DESTINATIONS_KEY, LOAN_USDT_INR_RATE_KEY],
          },
        },
        select: {
          key: true,
          value: true,
        },
      }),

      prisma.binaryTokenRate.findMany({
        where: {
          tokenType: {
            in: [
              BinaryTokenType.SMO,
              BinaryTokenType.SST,
              BinaryTokenType.SMM,
            ],
          },
        },
        select: {
          tokenType: true,
          rateInr: true,
          conversionEnabled: true,
        },
      }),
    ]);

    const settingMap = new Map(
      settings.map((setting) => [setting.key, setting.value]),
    );

    const configuredRate = settingMap.get(LOAN_USDT_INR_RATE_KEY);

    const usdtInrRate = new Prisma.Decimal(
      validPositiveRate(configuredRate)
        ? configuredRate as number
        : DEFAULT_USDT_INR_RATE,
    );

    const formattedTokenRates = Object.fromEntries(
      tokenRates.map((rate) => [
        rate.tokenType,
        {
          rateInr: rate.rateInr?.toString() ?? null,
          conversionEnabled:
            rate.conversionEnabled &&
            !!rate.rateInr &&
            rate.rateInr.greaterThan(0),
        },
      ]),
    );

    return NextResponse.json({
      success: true,
      destinations: parseDestinations(
        settingMap.get(DESTINATIONS_KEY),
      ),
      rates: {
        usdtInr: usdtInrRate.toString(),
        tokens: formattedTokenRates,
      },
    });
  } catch (error) {
    console.error("Loan payment destinations error:", error);

    return NextResponse.json(
      { error: "Unable to load loan repayment destinations." },
      { status: 500 },
    );
  }
}
