'use strict';

/**
 * Optional standalone cleanup script for cPanel Cron Jobs.
 * Example cron (every 30 minutes):
 *   */30 * * * * /home/cpaneluser/nodevenv/api.example.com/20/bin/node /home/cpaneluser/api.example.com/scripts/cleanup.js >/dev/null 2>&1
 */
const { validateConfig } = require('../src/config/env');
const { closePool } = require('../src/config/database');
const { runCleanup } = require('../src/services/cleanup.service');
const logger = require('../src/utils/logger');

async function main() {
  validateConfig();
  const result = await runCleanup();
  logger.info('Scheduled cleanup completed', result);
}

main()
  .catch((error) => {
    logger.error('Scheduled cleanup failed', { error });
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await closePool();
    } catch (_) {
      // ignore
    }
  });
