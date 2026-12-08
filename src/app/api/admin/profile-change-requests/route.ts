
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  ProfileChangeSection,
  ProfileChangeStatus,
  UserRole,
} from "@prisma/client";
import { decryptBankDetails } from "@/lib/bank-encryption";

export async function GET() {
  try {
    const admin = await getCurrentUser();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized." },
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
        { error: "Demo administrators cannot review requests." },
        { status: 403 }
      );
    }

    const pendingRequests = await prisma.profileChangeRequest.findMany({
      where: {
        status: ProfileChangeStatus.PENDING,
      },
      orderBy: {
        createdAt: "asc",
      },
      select: {
        id: true,
        userId: true,
        section: true,
        status: true,
        encryptedPayload: true,
        iv: true,
        authTag: true,
        bankAccountLast4: true,
        createdAt: true,
        user: {
          select: {
            name: true,
            email: true,
            phoneE164: true,
            postalCode: true,
          },
        },
      },
    });

    const requests = await Promise.all(
      pendingRequests.map(async (request) => {
        const proposed = decryptBankDetails({
          encryptedPayload: request.encryptedPayload,
          iv: request.iv,
          authTag: request.authTag,
        });

        let current: Record<string, string | null> = {};

        if (request.section === ProfileChangeSection.PROFILE) {
          current = {
            name: request.user.name,
            postalCode: request.user.postalCode,
          };
        }

        if (request.section === ProfileChangeSection.WALLET) {
          const wallet = await prisma.usdtWallet.findUnique({
            where: { userId: request.userId },
            select: {
              network: true,
              address: true,
            },
          });

          current = {
            network: wallet?.network ?? null,
            address: wallet?.address ?? null,
          };
        }

        if (request.section === ProfileChangeSection.BANK) {
          const bank = await prisma.bankAccount.findUnique({
            where: { userId: request.userId },
            select: {
              encryptedPayload: true,
              iv: true,
              authTag: true,
              accountLast4: true,
            },
          });

          let currentBank: Record<string, string> = {};

          if (bank) {
            const details = decryptBankDetails({
              encryptedPayload: bank.encryptedPayload,
              iv: bank.iv,
              authTag: bank.authTag,
            });

            currentBank = {
              accountHolderName: details.accountHolderName ?? "",
              bankName: details.bankName ?? "",
              ifscCode: details.ifscCode ?? "",
              branchName: details.branchName ?? "",
              accountType: details.accountType ?? "",
              accountLast4: bank.accountLast4,
            };
          }

          current = currentBank;
        }

        let proposedSafe: Record<string, string | null> = {
          ...proposed,
        };

        if (request.section === ProfileChangeSection.BANK) {
          proposedSafe = {
            accountHolderName: proposed.accountHolderName ?? "",
            bankName: proposed.bankName ?? "",
            ifscCode: proposed.ifscCode ?? "",
            branchName: proposed.branchName ?? "",
            accountType: proposed.accountType ?? "",
            accountLast4: request.bankAccountLast4,
          };
        }

        return {
          id: request.id,
          userId: request.userId,
          section: request.section,
          status: request.status,
          createdAt: request.createdAt,
          member: request.user,
          current,
          proposed: proposedSafe,
        };
      })
    );

    return NextResponse.json(
      { requests },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Admin profile change request retrieval failed:", error);

    return NextResponse.json(
      { error: "Unable to retrieve profile change requests." },
      { status: 500 }
    );
  }
}

const reviewSchema = z.object({
  requestId: z.string().min(1),
  action: z.enum(["APPROVE", "REJECT"]),
  adminNote: z.string().trim().max(1000).optional().default(""),
});

export async function POST(request: Request) {
  try {
    const admin = await getCurrentUser();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized." },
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
        { error: "Demo administrators cannot review requests." },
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

    const parsed = reviewSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Invalid review details.",
        },
        { status: 400 }
      );
    }

    const { requestId, action, adminNote } = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const changeRequest =
        await tx.profileChangeRequest.findUnique({
          where: { id: requestId },
        });

      if (!changeRequest) {
        throw new Error("REQUEST_NOT_FOUND");
      }

      // Serialize review with demo-to-genuine conversion.
      await tx.$queryRaw`
        SELECT "id" FROM "User" WHERE "id" = ${changeRequest.userId} FOR UPDATE
      `;

      const requestOwner = await tx.user.findUnique({
        where: { id: changeRequest.userId },
        select: { isDemo: true, demoConvertedAt: true },
      });

      if (!requestOwner) {
        throw new Error("REQUEST_OWNER_NOT_FOUND");
      }

      if (action === "APPROVE" && changeRequest.section === ProfileChangeSection.WALLET && (requestOwner.isDemo || (requestOwner.demoConvertedAt && changeRequest.createdAt < requestOwner.demoConvertedAt))) {
        throw new Error("WALLET_REQUEST_NOT_ELIGIBLE");
      }

      const nextStatus =
        action === "APPROVE"
          ? ProfileChangeStatus.APPROVED
          : ProfileChangeStatus.REJECTED;

      const reviewedAt = new Date();

      const claimed = await tx.profileChangeRequest.updateMany({
        where: {
          id: requestId,
          status: ProfileChangeStatus.PENDING,
        },
        data: {
          status: nextStatus,
          reviewedById: admin.id,
          reviewedAt,
          adminNote: adminNote || null,
        },
      });

      if (claimed.count !== 1) {
        throw new Error("REQUEST_ALREADY_REVIEWED");
      }

      if (action === "APPROVE") {
        const proposed = decryptBankDetails({
          encryptedPayload: changeRequest.encryptedPayload,
          iv: changeRequest.iv,
          authTag: changeRequest.authTag,
        });

        if (changeRequest.section === ProfileChangeSection.PROFILE) {
          if (!proposed.name || !proposed.postalCode) {
            throw new Error("INVALID_PROFILE_PAYLOAD");
          }

          await tx.user.update({
            where: { id: changeRequest.userId },
            data: {
              name: proposed.name,
              postalCode: proposed.postalCode,
            },
          });
        } else if (
          changeRequest.section === ProfileChangeSection.WALLET
        ) {
          const address = proposed.address;

          if (
            proposed.network !== "BEP20" ||
            !address ||
            !/^0x[a-fA-F0-9]{40}$/.test(address)
          ) {
            throw new Error("INVALID_WALLET_PAYLOAD");
          }

          await tx.usdtWallet.upsert({
            where: { userId: changeRequest.userId },
            create: {
              userId: changeRequest.userId,
              network: "BEP20",
              address,
              isActive: true,
            },
            update: {
              network: "BEP20",
              address,
              isActive: true,
            },
          });
        } else if (
          changeRequest.section === ProfileChangeSection.BANK
        ) {
          const accountNumber = proposed.accountNumber;
          const accountType = proposed.accountType;

          if (
            !proposed.accountHolderName ||
            !proposed.bankName ||
            !accountNumber ||
            !/^\d{8,18}$/.test(accountNumber) ||
            !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(
              proposed.ifscCode ?? ""
            ) ||
            !["SAVINGS", "CURRENT"].includes(accountType ?? "")
          ) {
            throw new Error("INVALID_BANK_PAYLOAD");
          }

          await tx.bankAccount.upsert({
            where: { userId: changeRequest.userId },
            create: {
              userId: changeRequest.userId,
              encryptedPayload: changeRequest.encryptedPayload,
              iv: changeRequest.iv,
              authTag: changeRequest.authTag,
              accountLast4:
                changeRequest.bankAccountLast4 ??
                accountNumber.slice(-4),
              encryptionVersion: 1,
            },
            update: {
              encryptedPayload: changeRequest.encryptedPayload,
              iv: changeRequest.iv,
              authTag: changeRequest.authTag,
              accountLast4:
                changeRequest.bankAccountLast4 ??
                accountNumber.slice(-4),
              encryptionVersion: 1,
            },
          });
        } else {
          throw new Error("INVALID_REQUEST_SECTION");
        }
      }

      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action:
            action === "APPROVE"
              ? "PROFILE_CHANGE_APPROVED"
              : "PROFILE_CHANGE_REJECTED",
          entityType: "ProfileChangeRequest",
          entityId: changeRequest.id,
          metadata: {
            section: changeRequest.section,
            userId: changeRequest.userId,
            status: nextStatus,
          },
        },
      });

      return {
        id: changeRequest.id,
        section: changeRequest.section,
        status: nextStatus,
        reviewedAt,
      };
    });

    return NextResponse.json({
      message:
        action === "APPROVE"
          ? "Change request approved successfully."
          : "Change request rejected successfully.",
      request: result,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "REQUEST_NOT_FOUND") {
        return NextResponse.json(
          { error: "Change request not found." },
          { status: 404 }
        );
      }

      if (error.message === "REQUEST_OWNER_NOT_FOUND") {
        return NextResponse.json({ error: "Request owner not found." }, { status: 404 });
      }

      if (error.message === "WALLET_REQUEST_NOT_ELIGIBLE") {
        return NextResponse.json({ error: "This wallet request was submitted during the demo period or belongs to a demo account and cannot be approved." }, { status: 409 });
      }

      if (error.message === "REQUEST_ALREADY_REVIEWED") {
        return NextResponse.json(
          { error: "This request has already been reviewed." },
          { status: 409 }
        );
      }

      if (error.message.startsWith("INVALID_")) {
        return NextResponse.json(
          {
            error: "Invalid submitted data. No changes were applied.",
          },
          { status: 400 }
        );
      }
    }

    console.error("Admin profile change review failed:", error);

    return NextResponse.json(
      { error: "Unable to process this change request." },
      { status: 500 }
    );
  }
}
