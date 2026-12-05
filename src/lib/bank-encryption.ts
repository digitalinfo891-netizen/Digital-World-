import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKey(): Buffer {
  const encoded = process.env.BANK_DETAILS_ENCRYPTION_KEY;
  if (!encoded) throw new Error("Bank encryption key is not configured.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new Error("Bank encryption key must decode to exactly 32 bytes.");
  return key;
}

export function encryptBankDetails(details: Record<string, string>) {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(details), "utf8"), cipher.final()]);
  return { encryptedPayload: encrypted.toString("base64"), iv: iv.toString("base64"), authTag: cipher.getAuthTag().toString("base64") };
}

export function decryptBankDetails(encrypted: { encryptedPayload: string; iv: string; authTag: string }): Record<string, string> {
  const iv = Buffer.from(encrypted.iv, "base64");
  const authTag = Buffer.from(encrypted.authTag, "base64");
  if (iv.length !== IV_LENGTH || authTag.length !== 16) throw new Error("Invalid encrypted bank details.");
  const decipher = createDecipheriv(ALGORITHM, getEncryptionKey(), iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encrypted.encryptedPayload, "base64")), decipher.final()]).toString("utf8");
  return JSON.parse(decrypted) as Record<string, string>;
}
