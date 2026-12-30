'use strict';

const { listen } = require('../src/server');

const sampleRow = {
  id: 1,
  guid: 'urn:grokbot:x-summary:2026-12-30-morning',
  title: 'X feed összefoglaló — 2026. dec. 30. reggel',
  summary:
    'AI (Mustafa Suleyman 2027-es jóslatai), Közgazdaság/Befektetés (uránpiac), IT/Tech (GitHub Copilot).',
  content_html:
    '<p>Az esti összefoglaló óta ezek az említésre méltó új posztok jöttek a listákról.</p><h3>AI</h3><ul><li>Ethan Mollick posztja</li></ul>',
  link: 'https://x.com',
  author: 'Grok Bot',
  categories: 'AI,Közgazdaság / Befektetés,IT / Tech',
  period_slot: 'morning',
  published_at: '2026-12-30 07:11:00',
  updated_at: '2026-12-30 17:20:49',
};

function testConfig(overrides = {}) {
  return {
    db: {
      host: 'localhost',
      port: 3306,
      user: 'feed',
      password: 'secret',
      database: 'rackkdan_grok',
      timezone: 'Europe/Budapest',
    },
    port: 0,
    feedBaseUrl: 'https://summaries.x.grok.kdanni.hu',
    feedTitle: 'X feed összefoglaló',
    feedSubtitle: 'Napi X lista összefoglalók a Grok Bottól',
    feedLimit: 30,
    feedToken: null,
    cacheMaxAgeSeconds: 120,
    ...overrides,
    db: {
      host: 'localhost',
      port: 3306,
      user: 'feed',
      password: 'secret',
      database: 'rackkdan_grok',
      timezone: 'Europe/Budapest',
      ...(overrides.db || {}),
    },
  };
}

function createFakeRepository({ rows = [sampleRow], pingError = null, fetchError = null } = {}) {
  return {
    async ping() {
      if (pingError) {
        throw pingError;
      }
    },
    async fetchSummaries() {
      if (fetchError) {
        throw fetchError;
      }
      return rows;
    },
    async close() {},
  };
}

async function withServer(server, fn) {
  const address = await listen(server, 0);
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

module.exports = {
  sampleRow,
  testConfig,
  createFakeRepository,
  withServer,
};
