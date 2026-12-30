'use strict';

const mysql = require('mysql2/promise');

const SELECT_SUMMARIES_SQL = `
SELECT
  id,
  guid,
  title,
  summary,
  content_html,
  link,
  author,
  categories,
  period_slot,
  DATE_FORMAT(published_at, '%Y-%m-%d %H:%i:%s') AS published_at,
  DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
FROM x_summaries
ORDER BY published_at DESC, id DESC
LIMIT ?
`.trim();

function createPool(dbConfig) {
  return mysql.createPool({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.database,
    waitForConnections: true,
    connectionLimit: 4,
    maxIdle: 2,
    idleTimeout: 60_000,
    enableKeepAlive: true,
    charset: 'utf8mb4',
    timezone: 'Z',
    dateStrings: true,
    namedPlaceholders: false,
  });
}

function createRepository(pool, { feedLimit }) {
  return {
    async ping() {
      const connection = await pool.getConnection();
      try {
        await connection.query('SELECT 1 AS ok');
      } finally {
        connection.release();
      }
    },

    async fetchSummaries() {
      const limit = Number.parseInt(feedLimit, 10);
      const [rows] = await pool.execute(SELECT_SUMMARIES_SQL, [limit]);
      return rows;
    },

    async close() {
      await pool.end();
    },
  };
}

module.exports = {
  SELECT_SUMMARIES_SQL,
  createPool,
  createRepository,
};
