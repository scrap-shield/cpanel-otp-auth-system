const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/+$/, '');
const CSRF_COOKIE_NAME = process.env.NEXT_PUBLIC_CSRF_COOKIE_NAME || 'csrf_token';
const DEFAULT_TIMEOUT_MS = 15000;

function getCookie(name) {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export class ApiClientError extends Error {
  constructor(message, { status = 0, code = 'UNKNOWN_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const headers = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  // Forward double-submit CSRF token on mutating requests when cookie exists
  if (method !== 'GET' && method !== 'HEAD') {
    const csrfToken = getCookie(CSRF_COOKIE_NAME);
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal: controller.signal,
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw new ApiClientError('Request timed out. Please check your connection and try again.', {
        status: 0,
        code: 'TIMEOUT',
      });
    }
    throw new ApiClientError(
      'Unable to reach the server. Please check your internet connection and try again.',
      { status: 0, code: 'NETWORK_ERROR' }
    );
  } finally {
    clearTimeout(timeoutId);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || (payload && payload.success === false)) {
    const message =
      (payload && payload.message) ||
      (response.status >= 500
        ? 'A server error occurred. Please try again later.'
        : 'Request failed. Please check your details and try again.');
    const code = (payload && payload.error && payload.error.code) || 'HTTP_ERROR';
    const details = (payload && payload.error && payload.error.details) || null;
    throw new ApiClientError(message, {
      status: response.status,
      code,
      details,
    });
  }

  return payload;
}

export const authApi = {
  register({ email, password }) {
    return request('/api/auth/register', {
      method: 'POST',
      body: { email, password },
    });
  },
  sendOtp({ email, purpose = 'email_verification' }) {
    return request('/api/auth/send-otp', {
      method: 'POST',
      body: { email, purpose },
    });
  },
  verifyOtp({ email, otp, purpose = 'email_verification' }) {
    return request('/api/auth/verify-otp', {
      method: 'POST',
      body: { email, otp, purpose },
    });
  },
  login({ email, password }) {
    return request('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  },
  logout() {
    return request('/api/auth/logout', {
      method: 'POST',
    });
  },
  forgotPassword({ email }) {
    return request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
  },
  resetPassword({ email, resetToken, otp, newPassword }) {
    return request('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email,
        ...(resetToken ? { resetToken } : {}),
        ...(otp ? { otp } : {}),
        newPassword,
      },
    });
  },
  me() {
    return request('/api/auth/me', { method: 'GET' });
  },
  health() {
    return request('/api/health', { method: 'GET' });
  },
};
