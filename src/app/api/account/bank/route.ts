
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decryptBankDetails } from "@/lib/bank-encryption";
import { ProfileChangeSection } from "@prisma/client";
import { createProfileChangeRequest } from "@/lib/profile-change-requests";

const bankSchema = z.object({
  accountHolderName: z.string().trim().min(2).max(100),
  bankName: z.string().trim().min(2).max(100),
  accountNumber: z.preprocess(
    (value) =>
      typeof value === "string" ? value.replace(/\s/g, "") : value,
    z.union([
      z.literal(""),
      z.string().regex(/^\d{8,18}$/, "Enter a valid account number."),
    ]).optional()
  ),
  ifscCode: z.string().trim().toUpperCase().regex(
    /^[A-Z]{4}0[A-Z0-9]{6}$/,
    "Enter a valid IFSC code."
  ),
  branchName: z.string().trim().max(100).optional().default(""),
  accountType: z.enum(["SAVINGS", "CURRENT"]),
});

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized." },
        { status: 401 }
      );
    }

    if (user.isDemo) {
      return NextResponse.json(
        { message: "Demo accounts cannot access bank details." },
        { status: 403 }
      );
    }

    const bankAccount = await prisma.bankAccount.findUnique({
      where: { userId: user.id },
      select: {
        encryptedPayload: true,
        iv: true,
        authTag: true,
        accountLast4: true,
        updatedAt: true,
      },
    });

    if (!bankAccount) {
      return NextResponse.json({ bankAccount: null });
    }

    const details = decryptBankDetails({
      encryptedPayload: bankAccount.encryptedPayload,
      iv: bankAccount.iv,
      authTag: bankAccount.authTag,
    });

    return NextResponse.json(
      {
        bankAccount: {
          accountHolderName: details.accountHolderName,
          bankName: details.bankName,
          ifscCode: details.ifscCode,
          branchName: details.branchName,
          accountType: details.accountType,
          accountLast4: bankAccount.accountLast4,
          hasAccountNumber: true,
          updatedAt: bankAccount.updatedAt,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Bank details retrieval failed:", error);

    return NextResponse.json(
      { message: "Unable to load bank details." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized." },
        { status: 401 }
      );
    }

    if (user.isDemo) {
      return NextResponse.json(
        { message: "Demo accounts cannot submit bank change requests." },
        { status: 403 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { message: "Invalid JSON body." },
        { status: 400 }
      );
    }

    const parsed = bankSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Please check the bank details.",
          errors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.bankAccount.findUnique({
      where: { userId: user.id },
      select: {
        encryptedPayload: true,
        iv: true,
        authTag: true,
      },
    });

    let accountNumber = parsed.data.accountNumber || "";

    if (!accountNumber && existing) {
      const previous = decryptBankDetails(existing);
      accountNumber = previous.accountNumber || "";
    }

    if (!accountNumber) {
      return NextResponse.json(
        { message: "Account number is required." },
        { status: 400 }
      );
    }

    const details: Record<string, string> = {
      accountHolderName: parsed.data.accountHolderName,
      bankName: parsed.data.bankName,
      accountNumber,
      ifscCode: parsed.data.ifscCode,
      branchName: parsed.data.branchName,
      accountType: parsed.data.accountType,
    };

    const changeRequest = await createProfileChangeRequest({
      userId: user.id,
      section: ProfileChangeSection.BANK,
      payload: details,
    });

    return NextResponse.json(
      {
        message: "Bank details change submitted for admin approval.",
        request: changeRequest,
        accountLast4: accountNumber.slice(-4),
      },
      { status: 202 }
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "PENDING_REQUEST_EXISTS"
    ) {
      return NextResponse.json(
        {
          message:
            "You already have a pending bank details change request.",
        },
        { status: 409 }
      );
    }

    console.error("Bank details change submission failed:", error);

    return NextResponse.json(
      {
        message: "Unable to submit bank details change request.",
      },
      { status: 500 }
    );
  }
}
