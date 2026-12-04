
import { NextResponse } from "next/server";
import { PaymentMethod, PaymentStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const UTR_REGEX = /^\d{12}$/;
const EVM_TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    // Demo accounts cannot submit real payment proofs.
    if (user.isDemo) {
      return NextResponse.json(
        { error: "Demo accounts cannot submit payment proofs." },
        { status: 403 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body." },
        { status: 400 },
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const input = body as Record<string, unknown>;

    const paymentId =
      typeof input.paymentId === "string"
        ? input.paymentId.trim()
        : "";

    const transactionRef =
      typeof input.transactionRef === "string"
        ? input.transactionRef.trim()
        : "";

    const payerReference =
      typeof input.payerReference === "string"
        ? input.payerReference.trim()
        : "";

    if (!paymentId || !transactionRef) {
      return NextResponse.json(
        { error: "Provide a valid payment ID and transaction reference." },
        { status: 400 },
      );
    }

    if (payerReference.length > 200) {
      return NextResponse.json(
        { error: "Payer reference is too long." },
        { status: 400 },
      );
    }

    const payment = await prisma.payment.findFirst({
      where: {
        id: paymentId,
        userId: user.id,
      },
      select: {
        id: true,
        method: true,
        currency: true,
        network: true,
        status: true,
      },
    });

    if (!payment) {
      return NextResponse.json(
        { error: "Payment not found." },
        { status: 404 },
      );
    }

    if (payment.status !== PaymentStatus.PENDING) {
      return NextResponse.json(
        { error: "This payment is not awaiting a new submission." },
        { status: 409 },
      );
    }

    // Validate the reference according to the payment method.
    if (
      payment.method === PaymentMethod.QR ||
      payment.method === PaymentMethod.UPI
    ) {
      if (payment.currency !== "INR") {
        return NextResponse.json(
          { error: "QR and UPI payments must use INR." },
          { status: 400 },
        );
      }

      if (!UTR_REGEX.test(transactionRef)) {
        return NextResponse.json(
          { error: "Enter a valid 12-digit UTR number." },
          { status: 400 },
        );
      }
    } else if (payment.method === PaymentMethod.USDT) {
      if (
        payment.currency !== "USDT" ||
        (payment.network !== "BEP20" &&
          payment.network !== "POLYGON")
      ) {
        return NextResponse.json(
          { error: "Invalid USDT payment currency or network." },
          { status: 400 },
        );
      }

      if (!EVM_TX_HASH_REGEX.test(transactionRef)) {
        return NextResponse.json(
          {
            error:
              "Enter a valid blockchain transaction hash beginning with 0x and containing 64 hexadecimal characters.",
          },
          { status: 400 },
        );
      }
    } else {
      return NextResponse.json(
        { error: "This payment method is not supported for proof submission." },
        { status: 400 },
      );
    }

    // Only one concurrent request can transition a pending payment.
    const transition = await prisma.payment.updateMany({
      where: {
        id: payment.id,
        userId: user.id,
        method: payment.method,
        currency: payment.currency,
        network: payment.network,
        status: PaymentStatus.PENDING,
      },
      data: {
        transactionRef,
        payerReference: payerReference || null,
        status: PaymentStatus.UNDER_REVIEW,
      },
    });

    if (transition.count !== 1) {
      return NextResponse.json(
        { error: "This payment is no longer awaiting submission." },
        { status: 409 },
      );
    }

    const updated = await prisma.payment.findUnique({
      where: { id: payment.id },
      select: {
        id: true,
        status: true,
        amount: true,
        currency: true,
        method: true,
        network: true,
        updatedAt: true,
      },
    });

    if (!updated) {
      console.error(
        "Payment update succeeded but the payment could not be retrieved.",
      );

      return NextResponse.json(
        {
          error:
            "Payment was updated, but its details could not be retrieved.",
        },
        { status: 500 },
      );
    }

    return NextResponse.json({
      payment: {
        ...updated,
        amount: updated.amount.toString(),
      },
      message:
        "Payment reference submitted successfully. Access will be granted only after independent admin verification.",
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error:
            "That transaction reference has already been submitted.",
        },
        { status: 409 },
      );
    }

    console.error("Payment submission failed:", error);

    return NextResponse.json(
      { error: "Unable to submit payment reference." },
      { status: 500 },
    );
  }
}
