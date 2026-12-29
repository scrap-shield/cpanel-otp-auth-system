'use strict';

const { config, validateConfig } = require('./config/env');
const { checkDatabaseHealth, closePool } = require('./config/database');
const { verifySmtpConnection } = require('./config/mailer');
const logger = require('./utils/logger');
const app = require('./app');

let server;

async function start() {
  validateConfig();

  // Verify database connectivity at startup (non-fatal warning so Passenger can report health)
  try {
    const dbOk = await checkDatabaseHealth();
    logger.info('Database connectivity check completed', { ok: dbOk });
  } catch (error) {
    logger.error('Database connectivity check failed on startup', { error });
  }

  // Verify SMTP connectivity at startup when enabled
  if (config.smtp.verifyOnStartup) {
    try {
      const smtpStatus = await verifySmtpConnection();
      logger.info('SMTP connectivity check completed', {
        configured: smtpStatus.configured,
        ok: smtpStatus.ok,
      });
    } catch (error) {
      logger.error('SMTP connectivity check failed on startup', {
        code: error.code || undefined,
      });
    }
  }

  // Passenger intercepts app.listen() automatically and binds its managed socket/port.
  server = app.listen(config.port, () => {
    logger.info('Auth API server listening', {
      env: config.nodeEnv,
      port: config.port,
    });
  });

  // Harden HTTP timeouts for shared hosting resources
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

function gracefulShutdown(signal) {
  logger.info('Received shutdown signal', { signal });
  if (server) {
    server.close(async () => {
      try {
        await closePool();
      } catch (error) {
        logger.warn('Error closing MySQL pool', { error });
      }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { error: reason });
});

if (require.main === module) {
  start().catch((error) => {
    logger.error('Fatal startup error', { error });
    process.exit(1);
  });
}

// Export app for Passenger/testing compatibility
module.exports = app;
