import test from "node:test";
import assert from "node:assert/strict";
import {
  base64ToBytes,
  base64UrlToBytes,
  bytesToBase64,
  bytesToBase64Url,
  createPinLockFields,
  isValidPinFormat,
  parseAppLockConfig,
  shouldAutoLock,
  verifyPinAgainstConfig,
} from "../src/lib/appLock.ts";

test("isValidPinFormat accepts 4 or 6 digits only", () => {
  assert.equal(isValidPinFormat("1234"), true);
  assert.equal(isValidPinFormat("123456"), true);
  assert.equal(isValidPinFormat("1234", 4), true);
  assert.equal(isValidPinFormat("1234", 6), false);
  assert.equal(isValidPinFormat("12345"), false);
  assert.equal(isValidPinFormat("12ab"), false);
  assert.equal(isValidPinFormat(""), false);
});

test("base64 and base64url round-trip bytes cleanly", () => {
  const sample = new Uint8Array([0, 1, 2, 62, 63, 128, 250, 255]);
  assert.deepEqual(base64ToBytes(bytesToBase64(sample)), sample);
  assert.deepEqual(base64UrlToBytes(bytesToBase64Url(sample)), sample);
  assert.equal(bytesToBase64Url(sample).includes("="), false);
});

test("createPinLockFields hashes PIN securely and verifies correctly", async () => {
  const fields = await createPinLockFields("4829");
  assert.equal(fields.pinLength, 4);
  assert.notEqual(fields.pinHash, "4829");
  assert.equal(await verifyPinAgainstConfig("4829", fields), true);
  assert.equal(await verifyPinAgainstConfig("4820", fields), false);
  assert.equal(await verifyPinAgainstConfig("004829", fields), false);

  const parsed = parseAppLockConfig(
    JSON.stringify({
      pinEnabled: true,
      ...fields,
      biometricsEnabled: false,
      autoLockMinutes: 5,
      updatedAt: 1000,
    })
  );
  assert.ok(parsed);
  assert.equal(parsed.pinLength, 4);
  assert.equal(parsed.biometricsEnabled, false);
  assert.equal(parsed.autoLockMinutes, 5);
});

test("parseAppLockConfig rejects malformed or incomplete configs", () => {
  assert.equal(parseAppLockConfig(null), null);
  assert.equal(parseAppLockConfig("{bad"), null);
  assert.equal(parseAppLockConfig(JSON.stringify({ pinEnabled: false })), null);
  assert.equal(parseAppLockConfig(JSON.stringify({ pinEnabled: true, pinSalt: "x" })), null);
});

test("shouldAutoLock respects immediate and timed auto-lock", () => {
  assert.equal(shouldAutoLock(null, 10_000, 5), false);
  assert.equal(shouldAutoLock(9_000, 10_000, 0), true);
  assert.equal(shouldAutoLock(0, 4 * 60 * 1000, 5), false);
  assert.equal(shouldAutoLock(0, 5 * 60 * 1000, 5), true);
});
