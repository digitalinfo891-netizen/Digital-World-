
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { EntitlementSource, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendTelegramAlert, telegramTimestamp } from "@/lib/telegram";
import {
  createSession,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth";
import { processRegistrationBaseRewards } from "@/lib/referral-rewards";

const REGISTRATION_LOCK_ID = BigInt("7319042712345");
const ROOT_USER_ID = "cmvg4l4o50000llokf68mavnx";
const REGISTRATION_CREDIT_ACTIVATION_FEE_INR = 200;

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9]{1,9}$/),
  countryCode: z.string().regex(/^\+\d{1,4}$/),
  phoneE164: z.string().regex(/^\+[1-9]\d{6,14}$/),
  postalCode: z.string().trim().min(2).max(16),
  email: z.union([
    z.string().trim().email().max(254),
    z.literal(""),
    z.null(),
  ]).optional(),
  password: z.string().min(8).max(128),
  referralCode: z.string().trim().min(1).max(32),
  termsAccepted: z.literal(true),
});

type PlacementNode = {
  id: string;
  parentId: string | null;
  position: "LEFT" | "RIGHT" | null;
  depth: number;
};

async function generateReferralCode(
  tx: Prisma.TransactionClient,
): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = `DR${randomBytes(5).toString("hex").toUpperCase()}`;

    const existing = await tx.user.findUnique({
      where: { referralCode: candidate },
      select: { id: true },
    });

    if (!existing) return candidate;
  }

  throw new Error("Could not generate a unique referral code.");
}

function findAvailableBinaryPosition(
  placements: PlacementNode[],
  sponsorPlacementId: string,
): {
  parentId: string;
  position: "LEFT" | "RIGHT";
  depth: number;
} {
  const children = new Map<
    string,
    { LEFT?: PlacementNode; RIGHT?: PlacementNode }
  >();

  for (const placement of placements) {
    if (!placement.parentId || !placement.position) continue;

    const current = children.get(placement.parentId) ?? {};

    if (current[placement.position]) {
      throw new Error("Duplicate binary placement position detected.");
    }

    current[placement.position] = placement;
    children.set(placement.parentId, current);
  }

  const queue: PlacementNode[] = [];
  const sponsor = placements.find(
    (placement) => placement.id === sponsorPlacementId,
  );

  if (!sponsor) {
    throw new Error("Sponsor binary placement not found.");
  }

  queue.push(sponsor);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentChildren = children.get(current.id) ?? {};

    if (!currentChildren.LEFT) {
      return {
        parentId: current.id,
        position: "LEFT",
        depth: current.depth + 1,
      };
    }

    if (!currentChildren.RIGHT) {
      return {
        parentId: current.id,
        position: "RIGHT",
        depth: current.depth + 1,
      };
    }

    queue.push(currentChildren.LEFT);
    queue.push(currentChildren.RIGHT);
  }

  throw new Error("No available binary placement was found.");
}

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Enter valid registration details and a referral code.",
        },
        { status: 400 },
      );
    }

    const {
      name,
      countryCode,
      phoneE164,
      postalCode,
      password,
    } = parsed.data;

    const emailValue = parsed.data.email?.trim().toLowerCase() || null;
    const suppliedReferralCode =
      parsed.data.referralCode.trim().toUpperCase();

    if (!phoneE164.startsWith(countryCode)) {
      return NextResponse.json(
        { error: "The mobile number does not match the selected country code." },
        { status: 400 },
      );
    }

    if (
      countryCode === "+91" &&
      !/^\+91[6-9]\d{9}$/.test(phoneE164)
    ) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit Indian mobile number." },
        { status: 400 },
      );
    }

    const normalizedPostalCode = postalCode.trim().toUpperCase();

    if (
      countryCode === "+91" &&
      !/^\d{6}$/.test(normalizedPostalCode)
    ) {
      return NextResponse.json(
        { error: "Enter a valid 6-digit Indian PIN code." },
        { status: 400 },
      );
    }

    if (
      countryCode !== "+91" &&
      !/^[A-Z0-9][A-Z0-9 -]{0,10}[A-Z0-9]$/.test(normalizedPostalCode)
    ) {
      return NextResponse.json(
        { error: "Enter a valid postal or ZIP code for your country." },
        { status: 400 },
      );
    }

    if (countryCode !== "+91" && !emailValue) {
      return NextResponse.json(
        { error: "Email is required for international registration." },
        { status: 400 },
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await prisma.$transaction(
      async (tx) => {
        // Serialize registrations so two requests cannot select the same slot.
        await tx.$queryRaw<Array<{ locked: number }>>`
          SELECT 1::int AS locked
          FROM (
            SELECT pg_advisory_xact_lock(${REGISTRATION_LOCK_ID})
          ) AS lock_result
        `;

        const existingUsername = await tx.user.findUnique({ where: { username: parsed.data.username }, select: { id: true } });
        if (existingUsername) throw new Error("DUPLICATE_USERNAME");

        const referrer = await tx.user.findUnique({
          where: { referralCode: suppliedReferralCode },
          select: {
            id: true,
            name: true,
            email: true,
            phoneE164: true,
            referralCode: true,
            isActive: true,
          },
        });

        if (!referrer || !referrer.isActive) {
          throw new Error("INVALID_REFERRAL");
        }

        if (referrer.phoneE164 === phoneE164 || (emailValue !== null && referrer.email?.toLowerCase() === emailValue)) {
          throw new Error("SELF_REFERRAL");
        }

        const directReferralCount = await tx.user.count({
          where: { referredById: referrer.id },
        });

        if (directReferralCount >= 2) {
          throw new Error("MAX_DIRECT_REFERRALS");
        }

        const sponsorPlacement = await tx.binaryPlacement.findUnique({
          where: { userId: referrer.id },
          select: { id: true },
        });

        if (!sponsorPlacement) {
          throw new Error("SPONSOR_PLACEMENT_MISSING");
        }

        const placements = await tx.binaryPlacement.findMany({
          select: {
            id: true,
            parentId: true,
            position: true,
            depth: true,
          },
        });

        const newPosition = findAvailableBinaryPosition(
          placements as PlacementNode[],
          sponsorPlacement.id,
        );

        const referralCode = await generateReferralCode(tx);

        const user = await tx.user.create({
          data: {
            name,
            username: parsed.data.username,
            email: emailValue,
            countryCode,
            phoneE164,
            postalCode: normalizedPostalCode,
            passwordHash,
            role: "LEARNER",
            referralCode,
            referredById: referrer.id,
            termsAccepted: parsed.data.termsAccepted,
            termsAcceptedAt: new Date(),
            termsVersion: "2026-11-25-v1",
          },
          select: {
            id: true,
            role: true,
            name: true,
            email: true,
            phoneE164: true,
            postalCode: true,
            referralCode: true,
          },
        });

        // INSERT only. Existing BinaryPlacement rows are never modified.
        const placement = await tx.binaryPlacement.create({
          data: {
            userId: user.id,
            parentId: newPosition.parentId,
            position: newPosition.position,
            depth: newPosition.depth,
          },
          select: {
            id: true,
            parentId: true,
            position: true,
            depth: true,
          },
        });

        // Automatically activate every newly registered learner in this transaction.
        const activationActor = await tx.user.findUnique({
          where: { id: ROOT_USER_ID },
          select: { id: true, role: true, isDemo: true, isActive: true },
        });

        if (!activationActor || activationActor.role !== "SUPER_ADMIN" || activationActor.isDemo || !activationActor.isActive) {
          throw new Error("REGISTRATION_ACTIVATION_ACTOR_UNAVAILABLE");
        }

        const wallet = await tx.creditWallet.upsert({
          where: { userId: user.id },
          create: { userId: user.id, balance: new Prisma.Decimal(0) },
          update: {},
          select: { id: true },
        });

        await tx.$queryRaw`SELECT "id" FROM "CreditWallet" WHERE "id" = ${wallet.id} FOR UPDATE`;
        const currentWallet = await tx.creditWallet.findUniqueOrThrow({
          where: { id: wallet.id },
          select: { balance: true },
        });

        const fee = new Prisma.Decimal(REGISTRATION_CREDIT_ACTIVATION_FEE_INR);
        const balanceBefore = currentWallet.balance;
        const balanceAfter = balanceBefore.minus(fee);

        const activation = await tx.creditActivation.create({
          data: { userId: user.id, activatedById: activationActor.id, feeAmount: fee, currency: "INR" },
          select: { id: true },
        });

        const creditTransaction = await tx.creditTransaction.create({
          data: {
            userId: user.id, walletId: wallet.id, activationId: activation.id,
            type: "ADMIN_DEBIT", amount: fee.negated(), balanceBefore, balanceAfter,
            description: "Credit Activation membership fee - automatic registration activation",
          },
          select: { id: true },
        });

        await tx.creditWallet.update({ where: { id: wallet.id }, data: { balance: balanceAfter } });

        const existingEntitlement = await tx.entitlement.findUnique({ where: { userId: user.id }, select: { id: true } });
        let entitlementId = existingEntitlement?.id ?? null;
        if (!entitlementId) {
          const entitlement = await tx.entitlement.create({
            data: {
              userId: user.id, paymentId: null, source: EntitlementSource.ADMIN,
              grantedById: activationActor.id,
              reason: "Lifetime access granted with automatic Credit Activation during registration.",
            },
            select: { id: true },
          });
          entitlementId = entitlement.id;
        }

        await tx.auditLog.create({
          data: {
            actorId: activationActor.id, action: "CREDIT_ACTIVATION_CREATED",
            entityType: "CreditActivation", entityId: activation.id,
            metadata: {
              userId: user.id, transactionId: creditTransaction.id, entitlementId,
              amountInr: REGISTRATION_CREDIT_ACTIVATION_FEE_INR,
              balanceBefore: balanceBefore.toString(), balanceAfter: balanceAfter.toString(),
              activationType: "AUTOMATIC_REGISTRATION_CREDIT_ACTIVATION",
            },
          },
        });
        const baseRewards = await processRegistrationBaseRewards(tx, user.id);

        return { user, referrer, placement, baseRewards };
      },
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );

    // Notifications are outside the transaction so Telegram failures
    // cannot undo or misreport a successful registration.
    try {
      await sendTelegramAlert([
        "DIGITAL WORLD - NEW REGISTRATION",
        "",
        `Name: ${result.user.name}`,
        `Mobile: ${countryCode}${"*".repeat(6)}${(result.user.phoneE164 ?? "").slice(-4)}`,
        `PIN / Post Code: ${result.user.postalCode}`,
        `Email: ${result.user.email || "Not provided"}`,
        `Referral code: ${result.user.referralCode}`,
        `Sponsor: ${result.referrer.name}`,
        `Binary parent: ${result.placement.parentId}`,
        `Binary position: ${result.placement.position}`,
                "Status: Registered",
        `Time: ${telegramTimestamp()}`,
      ].join("\n"));
    } catch (alertError) {
      console.error("[Telegram] Registration alert failed:", alertError);
    }

    // Send BASE reward notification independently of payment confirmation.
    try {
        await sendTelegramAlert([
          "DIGITAL WORLD - BASE REFERRAL ACTIVITY",
          "",
          "New member: " + result.user.name,
          "USDT credited in this event: 0.00000 USDT",
          "Reward type: BASE (registration-based)",
          "Payment: Not required",
          "Time: " + telegramTimestamp(),
        ].join("\n"));
    } catch (baseRewardAlertError) {
      console.error("[Telegram] BASE referral reward alert failed:", baseRewardAlertError);
    }
    const token = await createSession(result.user.id, result.user.role);

    const response = NextResponse.json(
      { ok: true, redirectTo: "/dashboard" },
      { status: 201 },
    );

    response.cookies.set(
      SESSION_COOKIE,
      token,
      sessionCookieOptions,
    );

    return response;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const errorCode = error instanceof Error ? error.message : "";

    const knownErrors: Record<
      string,
      { message: string; status: number }
    > = {
      DUPLICATE_USERNAME: { message: "This username is already taken. Please choose another.", status: 409 },
      SELF_REFERRAL: { message: "You cannot use your own referral code.", status: 400 },
INVALID_REFERRAL: {
        message: "This referral code is invalid or unavailable.",
        status: 400,
      },
      MAX_DIRECT_REFERRALS: { message: "This member already has 2 direct referrals. Please use another referral code.", status: 409 },
      REGISTRATION_ACTIVATION_ACTOR_UNAVAILABLE: { message: "Registration is temporarily unavailable. Please try again later.", status: 503 },
      SPONSOR_PLACEMENT_MISSING: {
        message: "This sponsor is not eligible for binary placement.",
        status: 400,
      },
    };

    if (knownErrors[errorCode]) {
      return NextResponse.json(
        { error: knownErrors[errorCode].message },
        { status: knownErrors[errorCode].status },
      );
    }

    console.error("Registration failed:", error);

    return NextResponse.json(
      { error: "Registration could not be completed." },
      { status: 500 },
    );
  }
}
