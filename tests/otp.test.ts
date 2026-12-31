import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generateOtpCode,
  hashOtpCode,
  maskEmail,
  verifyOtpHash,
} from "../src/lib/otp";
import { resendOtpSchema, verifyOtpSchema } from "../src/lib/validation";

test("generateOtpCode produces 6-digit numeric string", () => {
  for (let i = 0; i < 20; i++) {
    const code = generateOtpCode();
    assert.match(code, /^\d{6}$/);
  }
});

test("hashOtpCode and verifyOtpHash validate matching user+code and reject mismatches", () => {
  const hash = hashOtpCode("user_123", "482910");
  assert.equal(hash.length, 64);
  assert.equal(verifyOtpHash("user_123", "482910", hash), true);
  assert.equal(verifyOtpHash("user_123", "482911", hash), false);
  assert.equal(verifyOtpHash("user_999", "482910", hash), false);
});

test("maskEmail hides local-part characters safely", () => {
  assert.equal(maskEmail("sarah@example.com"), "sa***@example.com");
  assert.equal(maskEmail("a@b.co"), "a**@b.co");
});

test("OTP validation schemas enforce 6-digit format and challengeId", () => {
  assert.equal(
    verifyOtpSchema.safeParse({ challengeId: "chal_12345", code: "123456" }).success,
    true
  );
  assert.equal(
    verifyOtpSchema.safeParse({ challengeId: "chal_12345", code: "12ab56" }).success,
    false
  );
  assert.equal(
    verifyOtpSchema.safeParse({ challengeId: "chal_12345", code: "123" }).success,
    false
  );
  assert.equal(
    resendOtpSchema.safeParse({ challengeId: "chal_12345" }).success,
    true
  );
});
