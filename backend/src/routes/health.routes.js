'use strict';

const express = require('express');
const { checkDatabaseHealth } = require('../config/database');
const { verifySmtpConnection } = require('../config/mailer');
const logger = require('../utils/logger');

const router = express.Router();

router.get('/', async (req, res) => {
  const checkSmtp = req.query.smtp === 'true';
  const result = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    checks: {
      database: 'unknown',
      ...(checkSmtp ? { smtp: 'unknown' } : {}),
    },
  };

  let healthy = true;

  try {
    const dbOk = await checkDatabaseHealth();
    result.checks.database = dbOk ? 'ok' : 'error';
    if (!dbOk) healthy = false;
  } catch (error) {
    healthy = false;
    result.checks.database = 'error';
    logger.error('Health check database failure', { error });
  }

  if (checkSmtp) {
    try {
      const smtpStatus = await verifySmtpConnection();
      result.checks.smtp = smtpStatus.ok ? 'ok' : 'unconfigured';
      if (!smtpStatus.ok) healthy = false;
    } catch (error) {
      healthy = false;
      result.checks.smtp = 'error';
      logger.error('Health check SMTP failure', { code: error.code || undefined });
    }
  }

  result.status = healthy ? 'ok' : 'degraded';

  return res.status(healthy ? 200 : 503).json({
    success: healthy,
    message: healthy ? 'Service is healthy.' : 'Service is degraded.',
    data: result,
  });
});

module.exports = router;
