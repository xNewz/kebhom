export type PinLength = 4 | 6;

export interface AppLockConfig {
  pinEnabled: boolean;
  pinLength: PinLength;
  pinSalt: string; // base64
  pinHash: string; // base64 PBKDF2-SHA256
  biometricsEnabled: boolean;
  webauthnCredentialId?: string; // base64url
  autoLockMinutes: number; // 0 = immediate on hide, 1, 5, 15
  updatedAt: number;
}

export const PIN_PBKDF2_ITERATIONS = 120_000;
export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_SECONDS = 30;

export function appLockStorageKey(uid: string): string {
  return `kebhom:lock:${uid}`;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(base64url: string): Uint8Array {
  const padLen = (4 - (base64url.length % 4)) % 4;
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  return base64ToBytes(base64);
}

export function isValidPinFormat(pin: string, expectedLength?: PinLength): boolean {
  if (!/^\d+$/.test(pin)) return false;
  if (expectedLength) return pin.length === expectedLength;
  return pin.length === 4 || pin.length === 6;
}

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการเข้ารหัส Web Crypto");
  }
  return subtle;
}

export function generateRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export async function derivePinHash(pin: string, saltBase64: string): Promise<string> {
  const subtle = getSubtle();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    "raw",
    encoder.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const saltBytes = base64ToBytes(saltBase64);
  const saltBuffer = saltBytes.buffer.slice(
    saltBytes.byteOffset,
    saltBytes.byteOffset + saltBytes.byteLength
  ) as ArrayBuffer;
  const derivedBits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBuffer,
      iterations: PIN_PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return bytesToBase64(new Uint8Array(derivedBits));
}

export async function createPinLockFields(pin: string): Promise<{
  pinLength: PinLength;
  pinSalt: string;
  pinHash: string;
}> {
  if (!isValidPinFormat(pin)) {
    throw new Error("รหัส PIN ต้องเป็นตัวเลข 4 หรือ 6 หลัก");
  }
  const pinSalt = bytesToBase64(generateRandomBytes(16));
  const pinHash = await derivePinHash(pin, pinSalt);
  return {
    pinLength: pin.length as PinLength,
    pinSalt,
    pinHash,
  };
}

export async function verifyPinAgainstConfig(
  pin: string,
  config: Pick<AppLockConfig, "pinSalt" | "pinHash" | "pinLength">
): Promise<boolean> {
  if (!isValidPinFormat(pin, config.pinLength)) return false;
  try {
    const candidateHash = await derivePinHash(pin, config.pinSalt);
    return timingSafeEqualBytes(base64ToBytes(candidateHash), base64ToBytes(config.pinHash));
  } catch {
    return false;
  }
}

export function parseAppLockConfig(raw: string | null): AppLockConfig | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.pinEnabled || typeof parsed.pinSalt !== "string" || typeof parsed.pinHash !== "string") {
      return null;
    }
    const pinLength: PinLength = parsed.pinLength === 6 ? 6 : 4;
    const autoLockMinutes =
      typeof parsed.autoLockMinutes === "number" && parsed.autoLockMinutes >= 0
        ? parsed.autoLockMinutes
        : 5;
    return {
      pinEnabled: true,
      pinLength,
      pinSalt: parsed.pinSalt,
      pinHash: parsed.pinHash,
      biometricsEnabled: Boolean(parsed.biometricsEnabled && parsed.webauthnCredentialId),
      webauthnCredentialId:
        typeof parsed.webauthnCredentialId === "string" ? parsed.webauthnCredentialId : undefined,
      autoLockMinutes,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function shouldAutoLock(
  hiddenAtMs: number | null,
  nowMs: number,
  autoLockMinutes: number
): boolean {
  if (hiddenAtMs === null) return false;
  if (autoLockMinutes <= 0) return true;
  return nowMs - hiddenAtMs >= autoLockMinutes * 60 * 1000;
}

export async function isPlatformBiometricsAvailable(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (typeof window.PublicKeyCredential === "undefined") return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerPlatformBiometricCredential(params: {
  userId: string;
  userName: string;
  displayName: string;
}): Promise<string> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    throw new Error("อุปกรณ์นี้ไม่รองรับการยืนยันตัวตนด้วย Face ID / Touch ID");
  }
  const challenge = generateRandomBytes(32);
  const userIdBytes = new TextEncoder().encode(params.userId.slice(0, 64));

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: challenge as BufferSource,
      rp: {
        name: "Kebhom",
        id: window.location.hostname,
      },
      user: {
        id: userIdBytes as BufferSource,
        name: params.userName || "kebhom-user",
        displayName: params.displayName || "ผู้ใช้ Kebhom",
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 }, // ES256
        { type: "public-key", alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      timeout: 60_000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error("ไม่สามารถลงทะเบียน Face ID / Touch ID ได้");
  }
  return bytesToBase64Url(new Uint8Array(credential.rawId));
}

export async function verifyPlatformBiometricCredential(credentialIdBase64Url: string): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return false;
  }
  const challenge = generateRandomBytes(32);
  const rawId = base64UrlToBytes(credentialIdBase64Url);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: challenge as BufferSource,
      rpId: window.location.hostname,
      allowCredentials: [
        {
          id: rawId as BufferSource,
          type: "public-key",
        },
      ],
      userVerification: "required",
      timeout: 60_000,
    },
  });

  return assertion !== null;
}
