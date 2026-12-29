'use strict';

const { query } = require('../config/database');
const { config } = require('../config/env');
const logger = require('../utils/logger');

let lastCleanupAt = 0;
let cleanupInFlight = false;

/**
 * Deletes expired/stale OTP records and expired sessions using plain SQL.
 * Works on cPanel shared hosting where MySQL Event Scheduler is disabled.
 */
async function runCleanup() {
  const retentionHours = config.cleanup.otpRetentionHours;

  const otpResult = await query(
    `DELETE FROM email_otps
     WHERE (used_at IS NOT NULL AND used_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? HOUR))
        OR (expires_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? HOUR))`,
    [retentionHours, retentionHours]
  );

  const sessionResult = await query(
    `DELETE FROM sessions
     WHERE expires_at < UTC_TIMESTAMP(3)`
  );

  const deletedOtps = otpResult && typeof otpResult.affectedRows === 'number' ? otpResult.affectedRows : 0;
  const deletedSessions =
    sessionResult && typeof sessionResult.affectedRows === 'number' ? sessionResult.affectedRows : 0;

  if (deletedOtps > 0 || deletedSessions > 0) {
    logger.info('Expired auth records cleaned up', { deletedOtps, deletedSessions });
  }

  lastCleanupAt = Date.now();
  return { deletedOtps, deletedSessions };
}

/**
 * Opportunistic throttled cleanup invoked during auth operations.
 * Avoids persistent setInterval timers that can interfere with Passenger shutdown.
 */
function maybeRunCleanup() {
  const intervalMs = config.cleanup.intervalMinutes * 60 * 1000;
  if (cleanupInFlight || Date.now() - lastCleanupAt < intervalMs) {
    return;
  }

  cleanupInFlight = true;
  runCleanup()
    .catch((error) => {
      logger.warn('Opportunistic cleanup failed', { error });
    })
    .finally(() => {
      cleanupInFlight = false;
    });
}

module.exports = { runCleanup, maybeRunCleanup };
