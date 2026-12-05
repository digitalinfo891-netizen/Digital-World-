import { prisma } from "@/lib/prisma";
import { encryptBankDetails } from "@/lib/bank-encryption";
import { ProfileChangeSection, ProfileChangeStatus } from "@prisma/client";

type CreateProfileChangeInput = {
  userId: string;
  section: ProfileChangeSection;
  payload: Record<string, string>;
};

export async function createProfileChangeRequest({
  userId,
  section,
  payload,
}: CreateProfileChangeInput) {
  const existing = await prisma.profileChangeRequest.findFirst({
    where: {
      userId,
      section,
      status: ProfileChangeStatus.PENDING,
    },
    select: { id: true },
  });

  if (existing) {
    throw new Error("PENDING_REQUEST_EXISTS");
  }

  const encrypted = encryptBankDetails(payload);

  try {
    return await prisma.profileChangeRequest.create({
      data: {
        userId,
        section,
        ...encrypted,
        bankAccountLast4:
          section === ProfileChangeSection.BANK
            ? payload.accountNumber.slice(-4)
            : null,
      },
      select: {
        id: true,
        section: true,
        status: true,
        createdAt: true,
      },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new Error("PENDING_REQUEST_EXISTS");
    }

    throw error;
  }
}