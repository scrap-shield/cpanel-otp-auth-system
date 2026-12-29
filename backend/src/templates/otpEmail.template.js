'use strict';

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildOtpEmailTemplate({ appName, otp, purpose, expiryMinutes }) {
  const isReset = purpose === 'password_reset';
  const safeApp = escapeHtml(appName);
  const safeOtp = escapeHtml(otp);
  const safeExpiry = escapeHtml(String(expiryMinutes));

  const subject = isReset
    ? `${appName} - Password Reset Verification Code`
    : `${appName} - Email Verification Code`;

  const heading = isReset ? 'Reset your password' : 'Verify your email address';
  const intro = isReset
    ? `Use the verification code below to reset your ${safeApp} account password.`
    : `Use the verification code below to verify your email address for ${safeApp}.`;
  const ignoreNote = isReset
    ? 'If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.'
    : 'If you did not create an account, you can safely ignore this email.';

  const text = [
    `${appName}`,
    '',
    heading,
    '',
    isReset
      ? `Use the verification code below to reset your ${appName} account password:`
      : `Use the verification code below to verify your email address for ${appName}:`,
    '',
    `    ${otp}`,
    '',
    `This code expires in ${expiryMinutes} minutes.`,
    'For your security, do not share this code with anyone.',
    '',
    ignoreNote,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f5f7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 16px 32px;border-bottom:1px solid #f3f4f6;">
              <p style="margin:0;font-size:15px;font-weight:700;letter-spacing:-0.01em;color:#111827;">${safeApp}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;line-height:1.3;color:#111827;">${heading}</h1>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#4b5563;">${intro}</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
                <tr>
                  <td align="center" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:18px 24px;">
                    <span style="display:inline-block;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#0f172a;padding-left:8px;">${safeOtp}</span>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 10px 0;font-size:14px;line-height:1.5;color:#374151;">
                This code expires in <strong>${safeExpiry} minutes</strong>.
              </p>
              <p style="margin:0 0 20px 0;font-size:14px;line-height:1.5;color:#6b7280;">
                For your security, never share this code with anyone. Our team will never ask you for it.
              </p>
              <hr style="border:none;border-top:1px solid #f3f4f6;margin:20px 0;" />
              <p style="margin:0;font-size:13px;line-height:1.5;color:#9ca3af;">${ignoreNote}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

module.exports = { buildOtpEmailTemplate };
