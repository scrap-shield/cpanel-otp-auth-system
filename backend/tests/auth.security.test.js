'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

// Set deterministic test secrets before requiring modules
process.env.NODE_ENV = 'test';
process.env.OTP_SECRET = 'test_otp_secret_key_that_is_at_least_32_characters_long';
process.env.SESSION_SECRET = 'test_session_secret_key_that_is_at_least_32_characters_long';
process.env.CORS_ORIGINS = 'https://example.com';

const {
  generateOtp,
  hashOtp,
  safeEqualHex,
  createPasswordResetToken,
  verifyPasswordResetToken,
  hashPassword,
  verifyPassword,
  fingerprintPasswordHash,
} = require('../src/utils/crypto');
const { buildOtpEmailTemplate } = require('../src/templates/otpEmail.template');
const { schemas } = require('../src/middleware/validate.middleware');

test('generateOtp produces uniform 6-digit strings', () => {
  for (let i = 0; i < 50; i += 1) {
    const otp = generateOtp();
    assert.match(otp, /^\d{6}$/);
  }
});

test('hashOtp binds to email and purpose and compares in constant time', () => {
  const hash1 = hashOtp('User@Example.com', 'email_verification', '123456');
  const hash2 = hashOtp('user@example.com', 'email_verification', '123456');
  const hashDiffPurpose = hashOtp('user@example.com', 'password_reset', '123456');
  const hashDiffEmail = hashOtp('other@example.com', 'email_verification', '123456');
  const hashDiffOtp = hashOtp('user@example.com', 'email_verification', '654321');

  assert.equal(hash1.length, 64);
  assert.equal(safeEqualHex(hash1, hash2), true);
  assert.equal(safeEqualHex(hash1, hashDiffPurpose), false);
  assert.equal(safeEqualHex(hash1, hashDiffEmail), false);
  assert.equal(safeEqualHex(hash1, hashDiffOtp), false);
  assert.equal(safeEqualHex(hash1, 'short'), false);
});

test('password hashing uses bcrypt and verifies accurately', async () => {
  const hash = await hashPassword('StrongPass123');
  assert.notEqual(hash, 'StrongPass123');
  assert.equal(hash.startsWith('$2'), true);
  assert.equal(await verifyPassword('StrongPass123', hash), true);
  assert.equal(await verifyPassword('WrongPass123', hash), false);
});

test('password reset token validates signature, expiry, and password fingerprint', () => {
  const oldHash = '$2a$12$exampleoldhashvalue000000000000000000000000000000000';
  const token = createPasswordResetToken({
    otpId: 42,
    userId: 7,
    email: 'alice@example.com',
    passwordHash: oldHash,
    ttlMinutes: 10,
  });

  const payload = verifyPasswordResetToken(token);
  assert.ok(payload);
  assert.equal(payload.otpId, 42);
  assert.equal(payload.userId, 7);
  assert.equal(payload.email, 'alice@example.com');
  assert.equal(payload.fp, fingerprintPasswordHash(oldHash));

  // Tampered token fails
  assert.equal(verifyPasswordResetToken(`${token}x`), null);

  // Expired token fails
  const expired = createPasswordResetToken({
    otpId: 42,
    userId: 7,
    email: 'alice@example.com',
    passwordHash: oldHash,
    ttlMinutes: -1,
  });
  assert.equal(verifyPasswordResetToken(expired), null);
});

test('OTP email template builds escaped HTML and plain-text fallback', () => {
  const tpl = buildOtpEmailTemplate({
    appName: 'Example <App>',
    otp: '482910',
    purpose: 'email_verification',
    expiryMinutes: 5,
  });
  assert.match(tpl.subject, /Verification Code/);
  assert.match(tpl.text, /482910/);
  assert.match(tpl.html, /482910/);
  assert.equal(tpl.html.includes('<App>'), false);
  assert.equal(tpl.html.includes('&lt;App&gt;'), true);
});

test('Zod validation schemas accept valid input and reject weak/malformed input', () => {
  assert.equal(schemas.register.safeParse({ email: ' User@Example.com ', password: 'Password1' }).success, true);
  assert.equal(schemas.register.safeParse({ email: 'bad-email', password: 'Password1' }).success, false);
  assert.equal(schemas.register.safeParse({ email: 'a@b.com', password: 'short' }).success, false);
  assert.equal(schemas.verifyOtp.safeParse({ email: 'a@b.com', otp: '123456' }).success, true);
  assert.equal(schemas.verifyOtp.safeParse({ email: 'a@b.com', otp: '12ab56' }).success, false);
  assert.equal(
    schemas.resetPassword.safeParse({ email: 'a@b.com', newPassword: 'Password1' }).success,
    false
  );
  assert.equal(
    schemas.resetPassword.safeParse({ email: 'a@b.com', otp: '123456', newPassword: 'Password1' }).success,
    true
  );
});
