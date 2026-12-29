const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function validateEmail(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return 'Email address is required.';
  if (normalized.length > 255) return 'Email address is too long.';
  if (!EMAIL_REGEX.test(normalized)) return 'Please enter a valid email address.';
  return null;
}

export function validatePassword(password) {
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (password.length > 128) return 'Password must be 128 characters or fewer.';
  if (!/[A-Za-z]/.test(password)) return 'Password must include at least one letter.';
  if (!/[0-9]/.test(password)) return 'Password must include at least one number.';
  return null;
}

export function validateOtp(otp) {
  const cleaned = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleaned)) return 'Please enter the 6-digit verification code.';
  return null;
}
