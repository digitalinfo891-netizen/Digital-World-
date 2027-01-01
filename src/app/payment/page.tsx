import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PaymentForm from "./PaymentForm";
import PaymentHistory from "@/components/payments/PaymentHistory";

export const instant = false;

const SETTINGS_KEYS = [
  "LIFETIME_MEMBERSHIP_PRICE_INR",
  "LIFETIME_MEMBERSHIP_ENABLED",
  "MEMBERSHIP_USDT_INR_RATE",
  "LIFETIME_MEMBERSHIP_USDT_ENABLED",
  "PAYMENT_DESTINATIONS",
];

type Destination = {
  id: string;
  label: string;
  imageUrl?: string;
  upiId?: string;
  payeeName?: string;
  address?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDestinations(value: unknown) {
  const result: {
    qr: Destination[];
    upi: Destination[];
    bep20: Destination[];
    polygon: Destination[];
  } = {
    qr: [],
    upi: [],
    bep20: [],
    polygon: [],
  };

  if (!isRecord(value)) return result;

  const parseList = (input: unknown): Destination[] => {
    if (!Array.isArray(input)) return [];

    return input.flatMap((item) => {
      if (
        !isRecord(item) ||
        item.enabled !== true ||
        typeof item.id !== "string" ||
        typeof item.label !== "string"
      ) {
        return [];
      }

      return [{
        id: item.id,
        label: item.label,
        ...(typeof item.imageUrl === "string" && { imageUrl: item.imageUrl }),
        ...(typeof item.upiId === "string" && { upiId: item.upiId }),
        ...(typeof item.payeeName === "string" && { payeeName: item.payeeName }),
        ...(typeof item.address === "string" && { address: item.address }),
      }];
    });
  };

  result.qr = parseList(value.qr);
  result.upi = parseList(value.upi);
  result.bep20 = parseList(value.bep20);
  result.polygon = parseList(value.polygon);

  return result;
}

function validPrice(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0
    ? value
    : null;
}

export default async function PaymentPage() {
  const user = await requireUser();

  const [
    userPaymentPermission,
    entitlement,
    confirmedMembershipPayment,
    latestPayment,
    settings,
    paymentRecords,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { canPayWithUsdt: true },
    }),

    prisma.entitlement.findFirst({
      where: {
        userId: user.id,
        revokedAt: null,
        OR: [
          {
            source: "ADMIN",
            grantedById: { not: null },
          },
          {
            source: "PAYMENT",
            payment: {
              is: {
                status: "CONFIRMED",
                purpose: "LIFETIME_MEMBERSHIP",
              },
            },
          },
        ],
      },
      select: { id: true },
    }),

    // Only a genuinely confirmed lifetime-membership payment counts as paid.
    // An ADMIN/Credit Activation entitlement does not satisfy this query.
    prisma.payment.findFirst({
      where: {
        userId: user.id,
        purpose: "LIFETIME_MEMBERSHIP",
        status: "CONFIRMED",
      },
      select: { id: true },
    }),

    prisma.payment.findFirst({
      where: {
        userId: user.id,
        purpose: "LIFETIME_MEMBERSHIP",
        status: {
          in: ["PENDING", "UNDER_REVIEW"],
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        method: true,
        network: true,
        destinationSnapshot: true,
      },
    }),

    prisma.platformSetting.findMany({
      where: {
        key: { in: SETTINGS_KEYS },
      },
      select: {
        key: true,
        value: true,
      },
    }),

    prisma.payment.findMany({
      where: {
        userId: user.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        createdAt: true,
        method: true,
        network: true,
        amount: true,
        currency: true,
        transactionRef: true,
        payerReference: true,
        status: true,
        adminNote: true,
        purpose: true,
        destinationSnapshot: true,
      },
    }),
  ]);

  const settingMap = new Map(
    settings.map((setting) => [setting.key, setting.value]),
  );

  const membershipPriceInr = validPrice(
    settingMap.get("LIFETIME_MEMBERSHIP_PRICE_INR"),
  );

  const membershipUsdtInrRate = validPrice(
    settingMap.get("MEMBERSHIP_USDT_INR_RATE"),
  );

  const membershipEnabled =
    settingMap.get("LIFETIME_MEMBERSHIP_ENABLED") === true;

  const membershipUsdtEnabled =
    settingMap.get("LIFETIME_MEMBERSHIP_USDT_ENABLED") === true;

  const destinations = parseDestinations(
    settingMap.get("PAYMENT_DESTINATIONS"),
  );

  return (
    <>
      <PaymentForm
        hasAccess={Boolean(entitlement)}
        hasConfirmedPayment={Boolean(confirmedMembershipPayment)}
        isDemo={Boolean(user.isDemo)}
        membershipPriceInr={membershipPriceInr}
        membershipEnabled={membershipEnabled}
        membershipUsdtInrRate={membershipUsdtInrRate ?? 100}
        membershipUsdtEnabled={membershipUsdtEnabled}
        canPayWithUsdt={userPaymentPermission?.canPayWithUsdt === true}
        destinations={destinations}
        initialPayment={
          latestPayment
            ? {
                id: latestPayment.id,
                amount: latestPayment.amount.toString(),
                currency: latestPayment.currency,
                status: latestPayment.status,
                method: latestPayment.method,
                network: latestPayment.network,
                destinationSnapshot: isRecord(
                  latestPayment.destinationSnapshot,
                )
                  ? latestPayment.destinationSnapshot
                  : null,
              }
            : null
        }
      />

      <div
        id="payment-history"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-10 sm:px-6"
      >
        <PaymentHistory
          payments={paymentRecords.map((payment) => ({
            ...payment,
            amount: payment.amount.toString(),
          }))}
        />
      </div>
    </>
  );
}
