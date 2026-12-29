'use strict';

const mysql = require('mysql2/promise');
const { config } = require('./env');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.name,
  user: config.db.user,
  password: config.db.password,
  waitForConnections: true,
  connectionLimit: config.db.connectionLimit,
  maxIdle: Math.min(config.db.connectionLimit, 3),
  idleTimeout: 60000,
  queueLimit: 25,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  timezone: 'Z',
  dateStrings: false,
  charset: 'utf8mb4',
});

async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function withTransaction(callback) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (_) {
      // Ignore rollback errors so original error propagates
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function checkDatabaseHealth() {
  const [rows] = await pool.query('SELECT 1 AS ok');
  return Array.isArray(rows) && rows[0] && rows[0].ok === 1;
}

async function closePool() {
  await pool.end();
}

module.exports = {
  pool,
  query,
  withTransaction,
  checkDatabaseHealth,
  closePool,
};
