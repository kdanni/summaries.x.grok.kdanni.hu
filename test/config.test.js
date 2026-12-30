'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../src/config');
const { parseEnvFile } = require('../src/env');

describe('config', () => {
  const required = {
    DB_HOST: 'localhost',
    DB_USER: 'feed',
    DB_PASSWORD: 'secret',
    DB_NAME: 'rackkdan_grok',
  };

  it('loads defaults and required database settings', () => {
    const config = loadConfig(required);
    assert.equal(config.db.port, 3306);
    assert.equal(config.db.timezone, 'UTC');
    assert.equal(config.feedLimit, 30);
    assert.equal(config.feedToken, null);
    assert.equal(config.feedBaseUrl, 'https://summaries.x.grok.kdanni.hu');
  });

  it('requires database credentials', () => {
    assert.throws(() => loadConfig({}), /DB_HOST/);
  });

  it('keeps DB_TIMEZONE configurable as an IANA override', () => {
    const config = loadConfig({ ...required, DB_TIMEZONE: 'Europe/Budapest' });
    assert.equal(config.db.timezone, 'Europe/Budapest');
  });

  it('parses a local env file without overriding comments', () => {
    const parsed = parseEnvFile(`
# comment
DB_HOST=localhost
FEED_TITLE="X feed összefoglaló"
FEED_TOKEN=
`);
    assert.equal(parsed.DB_HOST, 'localhost');
    assert.equal(parsed.FEED_TITLE, 'X feed összefoglaló');
    assert.equal(parsed.FEED_TOKEN, '');
  });
});
