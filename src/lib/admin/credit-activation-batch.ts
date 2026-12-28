import { createHash } from "node:crypto";

export const CREDIT_ACTIVATION_BATCH_ROOT_USER_ID = "cmvg4l4o50000llokf68mavnx";
export const CREDIT_ACTIVATION_BATCH_MAX_LEVEL = 111;
export const CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL = 21;
export const CREDIT_ACTIVATION_BATCH_FEE_INR = 200;

export type CreditActivationBatchClassification = "ALREADY_HAS_LIFETIME_ACCESS" | "CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT" | "NEW_CREDIT_ACTIVATION_ELIGIBLE" | "PAYMENT_BACKED_ACTIVATION_REPAIR" | "PENDING_PAYMENT_PROTECTED" | "REVOKED_ENTITLEMENT_REVIEW" | "INVALID_ENTITLEMENT_REVIEW";

export interface CreditActivationBatchMemberState {
  userId: string; name: string; username: string | null; role: string; networkLevel: number; isDemo: boolean; hasCreditActivation: boolean; walletBalanceInr: string | null;
  entitlement: null | { id: string; paymentId: string | null; source: string; grantedById: string | null; revokedAt: Date | string | null };
  entitlementPaymentIsConfirmedLifetimeMembership: boolean; hasConfirmedLifetimePayment: boolean; hasPendingLifetimePayment: boolean;
}

export interface CreditActivationBatchClassificationResult { classification: CreditActivationBatchClassification; hasLifetimeAccess: boolean; proposedDebitInr: number; proposedDemoConversion: boolean; reason: string; }

export function classifyCreditActivationBatchMember(member: CreditActivationBatchMemberState): CreditActivationBatchClassificationResult {
  const entitlement = member.entitlement;
  if (entitlement?.revokedAt) return { classification: "REVOKED_ENTITLEMENT_REVIEW", hasLifetimeAccess: false, proposedDebitInr: 0, proposedDemoConversion: false, reason: "Revoked entitlement requires manual review." };
  if (entitlement) {
    const validAdmin = entitlement.source === "ADMIN" && Boolean(entitlement.grantedById);
    const validPayment = entitlement.source === "PAYMENT" && Boolean(entitlement.paymentId) && member.entitlementPaymentIsConfirmedLifetimeMembership;
    if (!validAdmin && !validPayment) return { classification: "INVALID_ENTITLEMENT_REVIEW", hasLifetimeAccess: false, proposedDebitInr: 0, proposedDemoConversion: false, reason: "Entitlement provenance is invalid or unverifiable." };
    if (member.hasCreditActivation) return { classification: "ALREADY_HAS_LIFETIME_ACCESS", hasLifetimeAccess: true, proposedDebitInr: 0, proposedDemoConversion: member.isDemo, reason: "Credit Activation and valid lifetime access already exist." };
    if (validPayment) return { classification: "PAYMENT_BACKED_ACTIVATION_REPAIR", hasLifetimeAccess: true, proposedDebitInr: 0, proposedDemoConversion: member.isDemo, reason: "Confirmed lifetime payment entitlement exists; repair the missing Credit Activation without another debit or entitlement grant." }; return { classification: "INVALID_ENTITLEMENT_REVIEW", hasLifetimeAccess: false, proposedDebitInr: 0, proposedDemoConversion: false, reason: "ADMIN entitlement exists without Credit Activation; manual review required." };
  }
  if (member.hasConfirmedLifetimePayment) return { classification: "INVALID_ENTITLEMENT_REVIEW", hasLifetimeAccess: false, proposedDebitInr: 0, proposedDemoConversion: false, reason: "Confirmed lifetime payment exists without its expected entitlement." };
  if (member.hasPendingLifetimePayment) return { classification: "PENDING_PAYMENT_PROTECTED", hasLifetimeAccess: false, proposedDebitInr: 0, proposedDemoConversion: false, reason: "Pending lifetime payment is protected." };
  if (member.hasCreditActivation) return { classification: "CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT", hasLifetimeAccess: false, proposedDebitInr: 0, proposedDemoConversion: member.isDemo, reason: "Existing Credit Activation needs an admin lifetime grant; no debit." };
  return { classification: "NEW_CREDIT_ACTIVATION_ELIGIBLE", hasLifetimeAccess: false, proposedDebitInr: 200, proposedDemoConversion: member.isDemo, reason: "Create Credit Activation and debit 200; negative wallet balance is allowed." };
}

export function createCreditActivationBatchSnapshotHash(members: CreditActivationBatchMemberState[], maximumLevel = CREDIT_ACTIVATION_BATCH_MAX_LEVEL): string {
  const canonical = [...members].sort((a, b) => a.userId.localeCompare(b.userId) || a.networkLevel - b.networkLevel).map((member) => ({
    userId: member.userId, role: member.role, networkLevel: member.networkLevel, isDemo: member.isDemo, hasCreditActivation: member.hasCreditActivation, walletBalanceInr: member.walletBalanceInr,
    entitlement: member.entitlement ? { id: member.entitlement.id, paymentId: member.entitlement.paymentId, source: member.entitlement.source, grantedById: member.entitlement.grantedById, revokedAt: member.entitlement.revokedAt ? new Date(member.entitlement.revokedAt).toISOString() : null } : null,
    entitlementPaymentIsConfirmedLifetimeMembership: member.entitlementPaymentIsConfirmedLifetimeMembership, hasConfirmedLifetimePayment: member.hasConfirmedLifetimePayment, hasPendingLifetimePayment: member.hasPendingLifetimePayment,
  }));
  return createHash("sha256").update(JSON.stringify({ maximumLevel, members: canonical })).digest("hex");
}
