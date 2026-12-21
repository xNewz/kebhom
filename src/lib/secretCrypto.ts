import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "enc:v1:";
const KEY_DOMAIN_SALT = "kebhom:user-settings-secrets:v1";

function envValue(value?: string): string | undefined {
  return value?.trim().replace(/^(['"])([\s\S]*)\1$/, "$2").trim() || undefined;
}

function getEncryptionKey(): Buffer {
  const material =
    envValue(process.env.SETTINGS_ENCRYPTION_KEY) ||
    envValue(process.env.API_SECRET_KEY) ||
    envValue(process.env.FIREBASE_PRIVATE_KEY);

  if (!material) {
    throw new Error(
      "Missing server encryption key (set SETTINGS_ENCRYPTION_KEY or API_SECRET_KEY in environment)"
    );
  }

  return createHash("sha256").update(`${KEY_DOMAIN_SALT}:${material}`).digest();
}

export function isEncryptedSecret(value?: string | null): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

/**
 * Encrypts a secret string using AES-256-GCM for storage in Firestore.
 * Returns "" for empty input and leaves already-encrypted values untouched.
 */
export function encryptSecret(plain?: string | null): string {
  const trimmed = plain?.trim() || "";
  if (!trimmed) return "";
  if (isEncryptedSecret(trimmed)) return trimmed;

  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts an AES-256-GCM secret string from Firestore.
 * Gracefully falls back to returning legacy plaintext values so existing users keep working
 * until their next save re-encrypts the field.
 */
export function decryptSecret(stored?: string | null): string {
  const trimmed = stored?.trim() || "";
  if (!trimmed) return "";
  if (!isEncryptedSecret(trimmed)) return trimmed;

  const parts = trimmed.slice(PREFIX.length).split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format");
  }

  const [ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(dataB64, "base64");

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}
