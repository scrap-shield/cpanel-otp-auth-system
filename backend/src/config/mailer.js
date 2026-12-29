'use strict';

const nodemailer = require('nodemailer');
const { config } = require('./env');

let transporter = null;

function isSmtpConfigured() {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.password && config.smtp.fromEmail);
}

function getTransporter() {
  if (transporter) return transporter;
  if (!isSmtpConfigured()) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure, // true for 465 (SSL/TLS), false for 587 (STARTTLS)
    requireTLS: !config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.password,
    },
    pool: false, // Safer on shared hosting where idle SMTP sockets are killed quickly
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: {
      rejectUnauthorized: config.isProduction,
      minVersion: 'TLSv1.2',
    },
  });

  return transporter;
}

async function verifySmtpConnection() {
  const client = getTransporter();
  if (!client) {
    return { configured: false, ok: false, message: 'SMTP not configured' };
  }
  await client.verify();
  return { configured: true, ok: true, message: 'SMTP connection verified' };
}

module.exports = {
  getTransporter,
  isSmtpConfigured,
  verifySmtpConnection,
};
