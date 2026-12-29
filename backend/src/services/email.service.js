'use strict';

const { config } = require('../config/env');
const { getTransporter } = require('../config/mailer');
const { buildOtpEmailTemplate } = require('../templates/otpEmail.template');
const { ApiError } = require('../utils/apiError');
const logger = require('../utils/logger');

async function sendOtpEmail({ to, otp, purpose }) {
  const transporter = getTransporter();
  if (!transporter) {
    logger.error('SMTP send skipped because SMTP is not configured');
    throw new ApiError(
      503,
      'Email delivery service is temporarily unavailable. Please try again later.',
      'SMTP_UNAVAILABLE'
    );
  }

  const { subject, text, html } = buildOtpEmailTemplate({
    appName: config.appName,
    otp,
    purpose,
    expiryMinutes: config.otp.expiryMinutes,
  });

  const safeFromName = String(config.smtp.fromName || 'Example').replace(/["\r\n]/g, '');

  try {
    const info = await transporter.sendMail({
      from: `"${safeFromName}" <${config.smtp.fromEmail}>`,
      to,
      subject,
      text,
      html,
    });

    logger.info('OTP email dispatched', {
      purpose,
      messageId: info && info.messageId ? info.messageId : undefined,
    });
    return { messageId: info && info.messageId ? info.messageId : null };
  } catch (error) {
    logger.error('SMTP email dispatch failed', {
      purpose,
      code: error.code || undefined,
      responseCode: error.responseCode || undefined,
    });
    throw new ApiError(
      502,
      'Unable to send verification email at this time. Please try again later.',
      'EMAIL_DELIVERY_FAILED'
    );
  }
}

module.exports = { sendOtpEmail };
