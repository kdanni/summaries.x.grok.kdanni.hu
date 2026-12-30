'use strict';

const { loadEnvFile } = require('./src/env');
const { loadConfig } = require('./src/config');
const { createPool, createRepository } = require('./src/db');
const { createServer, listen } = require('./src/server');

loadEnvFile();

async function main() {
  const config = loadConfig();
  const pool = createPool(config.db);
  const repository = createRepository(pool, { feedLimit: config.feedLimit });
  const server = createServer({ config, repository });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down`);
    server.close();
    try {
      await repository.close();
    } catch (error) {
      console.error('Failed to close MySQL pool:', error && error.code ? error.code : 'db_error');
    }
    process.exit(0);
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });

  await listen(server, config.port);
  console.log(`Feed server listening on port ${config.port}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error && error.message ? error.message : 'Failed to start feed server');
    process.exit(1);
  });
}

module.exports = {
  main,
};
