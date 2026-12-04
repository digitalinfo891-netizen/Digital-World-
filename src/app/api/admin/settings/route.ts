
import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PRICE_KEY = "LIFETIME_MEMBERSHIP_PRICE_INR";
const ENABLED_KEY = "LIFETIME_MEMBERSHIP_ENABLED";
const USDT_PRICE_KEY = "LIFETIME_MEMBERSHIP_PRICE_USDT";
const USDT_ENABLED_KEY = "LIFETIME_MEMBERSHIP_USDT_ENABLED";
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

const EMPTY_DESTINATIONS: DestinationConfig = {
  qr: [],
  upi: [],
  bep20: [],
  polygon: [],
};

async function getAdmin() {
  const user = await getCurrentUser();

  if (
    !user ||
    user.isDemo ||
    (user.role !== UserRole.ADMIN &&
      user.role !== UserRole.SUPER_ADMIN)
  ) {
    return null;
  }

  return user;
}

function validPrice(
  value: unknown,
  decimals: number,
  max: number
): boolean {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > max
  ) {
    return false;
  }

  const multiplier = 10 ** decimals;

  return Math.round(value * multiplier) === value * multiplier;
}

function validateDestinations(
  value: unknown
): DestinationConfig | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return null;
  }

  const input = value as Record<string, unknown>;

  const result: DestinationConfig = {
    qr: [],
    upi: [],
    bep20: [],
    polygon: [],
  };

  const types = ["qr", "upi", "bep20", "polygon"] as const;

  for (const type of types) {
    const items = input[type];

    if (!Array.isArray(items) || items.length > 20) {
      return null;
    }

    const ids = new Set<string>();

    for (const item of items) {
      if (
        !item ||
        typeof item !== "object" ||
        Array.isArray(item)
      ) {
        return null;
      }

      const entry = item as Record<string, unknown>;

      if (
        typeof entry.id !== "string" ||
        entry.id.length < 1 ||
        entry.id.length > 80 ||
        ids.has(entry.id) ||
        typeof entry.label !== "string" ||
        entry.label.trim().length < 1 ||
        entry.label.length > 80 ||
        typeof entry.enabled !== "boolean"
      ) {
        return null;
      }

      ids.add(entry.id);

      const destination: Destination = {
        id: entry.id,
        label: entry.label.trim(),
        enabled: entry.enabled,
      };

      if (type === "qr") {
        if (
          typeof entry.imageUrl !== "string" ||
          entry.imageUrl.length > 1000
        ) {
          return null;
        }

        try {
          const url = new URL(entry.imageUrl);

          if (
            url.protocol !== "https:" ||
            url.hostname !== "res.cloudinary.com"
          ) {
            return null;
          }
        } catch {
          return null;
        }

        destination.imageUrl = entry.imageUrl;
      }

      if (type === "upi") {
        if (
          typeof entry.upiId !== "string" ||
          !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,64}$/.test(
            entry.upiId
          ) ||
          typeof entry.payeeName !== "string" ||
          entry.payeeName.trim().length < 1 ||
          entry.payeeName.length > 100
        ) {
          return null;
        }

        destination.upiId = entry.upiId.trim();
        destination.payeeName = entry.payeeName.trim();
      }

      if (type === "bep20" || type === "polygon") {
        if (
          typeof entry.address !== "string" ||
          !/^0x[a-fA-F0-9]{40}$/.test(entry.address)
        ) {
          return null;
        }

        destination.address = entry.address;
      }

      result[type].push(destination);
    }
  }

  return result;
}

export async function GET() {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const settings = await prisma.platformSetting.findMany({
      where: {
        key: {
          in: [
            PRICE_KEY,
            ENABLED_KEY,
            USDT_PRICE_KEY,
            USDT_ENABLED_KEY,
            DESTINATIONS_KEY,
          ],
        },
      },
    });

    const getValue = (key: string) =>
      settings.find((setting) => setting.key === key)?.value;

    const price = getValue(PRICE_KEY);
    const enabled = getValue(ENABLED_KEY);
    const usdtPrice = getValue(USDT_PRICE_KEY);
    const usdtEnabled = getValue(USDT_ENABLED_KEY);
    const destinations = getValue(DESTINATIONS_KEY);

    const parsedDestinations = validateDestinations(
      destinations ?? EMPTY_DESTINATIONS
    );

    return NextResponse.json({
      membershipPriceInr:
        typeof price === "number" ? price : null,

      membershipEnabled:
        typeof enabled === "boolean" ? enabled : false,

      configured:
        typeof price === "number" && price > 0,

      membershipPriceUsdt:
        typeof usdtPrice === "number" ? usdtPrice : null,

      membershipUsdtEnabled:
        typeof usdtEnabled === "boolean" ? usdtEnabled : false,

      usdtConfigured:
        typeof usdtPrice === "number" && usdtPrice > 0,

      destinations:
        parsedDestinations ?? EMPTY_DESTINATIONS,
    });
  } catch (error) {
    console.error("Settings GET error:", error);

    return NextResponse.json(
      { error: "Unable to load settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON." },
        { status: 400 }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Invalid settings data." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;

    const price = input.membershipPriceInr;
    const enabled = input.membershipEnabled;

    if (!validPrice(price, 2, 10000000)) {
      return NextResponse.json(
        {
          error:
            "Enter a valid INR price with up to two decimal places.",
        },
        { status: 400 }
      );
    }

    if (typeof enabled !== "boolean") {
      return NextResponse.json(
        { error: "Invalid membership enabled value." },
        { status: 400 }
      );
    }

    const hasUsdtPrice = Object.hasOwn(
      input,
      "membershipPriceUsdt"
    );

    const hasUsdtEnabled = Object.hasOwn(
      input,
      "membershipUsdtEnabled"
    );

    const hasDestinations = Object.hasOwn(
      input,
      "destinations"
    );

    if (
      hasUsdtPrice &&
      !validPrice(input.membershipPriceUsdt, 8, 1000000)
    ) {
      return NextResponse.json(
        {
          error:
            "Enter a valid USDT price with up to eight decimal places.",
        },
        { status: 400 }
      );
    }

    if (
      hasUsdtEnabled &&
      typeof input.membershipUsdtEnabled !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid USDT enabled value." },
        { status: 400 }
      );
    }

    let destinations: DestinationConfig | undefined;

    if (hasDestinations) {
      const validated = validateDestinations(
        input.destinations
      );

      if (!validated) {
        return NextResponse.json(
          {
            error:
              "Invalid payment destinations. Check labels, addresses and image URLs.",
          },
          { status: 400 }
        );
      }

      destinations = validated;
    }

    await prisma.$transaction(async (tx) => {
      await tx.platformSetting.upsert({
        where: { key: PRICE_KEY },
        create: {
          key: PRICE_KEY,
          value: price as number,
        },
        update: {
          value: price as number,
        },
      });

      await tx.platformSetting.upsert({
        where: { key: ENABLED_KEY },
        create: {
          key: ENABLED_KEY,
          value: enabled,
        },
        update: {
          value: enabled,
        },
      });

      if (hasUsdtPrice) {
        await tx.platformSetting.upsert({
          where: { key: USDT_PRICE_KEY },
          create: {
            key: USDT_PRICE_KEY,
            value: input.membershipPriceUsdt as number,
          },
          update: {
            value: input.membershipPriceUsdt as number,
          },
        });
      }

      if (hasUsdtEnabled) {
        await tx.platformSetting.upsert({
          where: { key: USDT_ENABLED_KEY },
          create: {
            key: USDT_ENABLED_KEY,
            value: input.membershipUsdtEnabled as boolean,
          },
          update: {
            value: input.membershipUsdtEnabled as boolean,
          },
        });
      }

      if (destinations) {
        const jsonValue = JSON.parse(
          JSON.stringify(destinations)
        ) as Prisma.InputJsonValue;

        await tx.platformSetting.upsert({
          where: { key: DESTINATIONS_KEY },
          create: {
            key: DESTINATIONS_KEY,
            value: jsonValue,
          },
          update: {
            value: jsonValue,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: "PLATFORM_SETTINGS_UPDATED",
          entityType: "PlatformSetting",
          metadata: {
            membershipPriceInr: price as number,
            membershipEnabled: enabled,

            ...(hasUsdtPrice
              ? {
                  membershipPriceUsdt:
                    input.membershipPriceUsdt as number,
                }
              : {}),

            ...(hasUsdtEnabled
              ? {
                  membershipUsdtEnabled:
                    input.membershipUsdtEnabled as boolean,
                }
              : {}),

            ...(destinations
              ? {
                  destinationCounts: {
                    qr: destinations.qr.length,
                    upi: destinations.upi.length,
                    bep20: destinations.bep20.length,
                    polygon: destinations.polygon.length,
                  },
                }
              : {}),
          },
        },
      });
    });

    return NextResponse.json({
      success: true,
      membershipPriceInr: price as number,
      membershipEnabled: enabled,
      message: "Settings updated successfully.",
    });
  } catch (error) {
    console.error("Settings PATCH error:", error);

    return NextResponse.json(
      { error: "Unable to update settings." },
      { status: 500 }
    );
  }
}
