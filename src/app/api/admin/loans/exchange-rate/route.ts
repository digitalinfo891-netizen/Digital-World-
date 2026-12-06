
import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


const SETTING_KEY = "LOAN_USDT_INR_RATE";
const DEFAULT_RATE = new Prisma.Decimal(100);

const schema = z.object({
  rate: z.string().trim().regex(
    /^(?:0|[1-9]\d{0,7})(?:\.\d{1,4})?$/,
    "Enter a valid rate with up to 4 decimal places."
  ),
});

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

export async function GET() {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const setting = await prisma.platformSetting.findUnique({
      where: { key: SETTING_KEY },
      select: { value: true, updatedAt: true },
    });

    let rate = DEFAULT_RATE;

    if (setting?.value !== undefined) {
      try {
        const configured = new Prisma.Decimal(
          String(setting.value)
        );

        if (configured.isFinite() && configured.gt(0)) {
          rate = configured;
        }
      } catch {
        rate = DEFAULT_RATE;
      }
    }

    return NextResponse.json({
      success: true,
      currencyPair: "USDT/INR",
      rate: rate.toString(),
      defaultRate: DEFAULT_RATE.toString(),
      updatedAt: setting?.updatedAt ?? null,
    });
  } catch (error) {
    console.error("Loan exchange rate fetch failed:", error);

    return NextResponse.json(
      { error: "Unable to load loan exchange rate." },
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
        { error: "Invalid JSON body." },
        { status: 400 }
      );
    }

    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid rate." },
        { status: 400 }
      );
    }

    const rate = new Prisma.Decimal(parsed.data.rate);

    if (
      !rate.isFinite() ||
      !rate.gt(0) ||
      rate.gt(100000000)
    ) {
      return NextResponse.json(
        { error: "Exchange rate must be greater than zero and within the allowed limit." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const previous = await tx.platformSetting.findUnique({
        where: { key: SETTING_KEY },
        select: { value: true },
      });

      const previousRate =
        previous?.value === undefined
          ? DEFAULT_RATE.toString()
          : String(previous.value);

      const saved = await tx.platformSetting.upsert({
        where: { key: SETTING_KEY },
        create: {
          key: SETTING_KEY,
          value: rate.toString(),
        },
        update: {
          value: rate.toString(),
        },
        select: {
          value: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: "LOAN_USDT_INR_RATE_UPDATED",
          entityType: "PlatformSetting",
          metadata: {
            settingKey: SETTING_KEY,
            previousRate,
            newRate: rate.toString(),
            currencyPair: "USDT/INR",
          },
        },
      });

      return saved;
    });

    return NextResponse.json({
      success: true,
      message: "Loan exchange rate updated successfully.",
      currencyPair: "USDT/INR",
      rate: rate.toString(),
      updatedAt: result.updatedAt,
    });
  } catch (error) {
    console.error("Loan exchange rate update failed:", error);

    return NextResponse.json(
      { error: "Unable to update loan exchange rate." },
      { status: 500 }
    );
  }
}
