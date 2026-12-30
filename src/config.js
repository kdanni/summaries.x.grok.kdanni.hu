'use strict';

const { assertValidTimeZone } = require('./dates');

function readString(env, key, fallback) {
  const value = env[key];
  if (value == null || String(value).trim() === '') {
    return fallback;
  }
  return String(value).trim();
}

function readRequired(env, key) {
  const value = readString(env, key, '');
  if (!value) {
    throw new Error(`Missing required environment variable ${key}`);
  }
  return value;
}

function readInteger(env, key, fallback, { min, max }) {
  const raw = readString(env, key, '');
  if (!raw) {
    return fallback;
  }
  const value = Number.parseInt(raw, 10);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${key} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function normalizeBaseUrl(url) {
  return url.replace(/\/+$/, '');
}

function loadConfig(env = process.env) {
  const timeZone = readString(env, 'DB_TIMEZONE', 'Europe/Budapest');
  assertValidTimeZone(timeZone);

  const feedToken = readString(env, 'FEED_TOKEN', '');

  return {
    db: {
      host: readRequired(env, 'DB_HOST'),
      port: readInteger(env, 'DB_PORT', 3306, { min: 1, max: 65535 }),
      user: readRequired(env, 'DB_USER'),
      password: env.DB_PASSWORD == null ? '' : String(env.DB_PASSWORD),
      database: readRequired(env, 'DB_NAME'),
      timezone: timeZone,
    },
    port: readInteger(env, 'PORT', 3000, { min: 1, max: 65535 }),
    feedBaseUrl: normalizeBaseUrl(
      readString(env, 'FEED_BASE_URL', 'https://summaries.x.grok.kdanni.hu'),
    ),
    feedTitle: readString(env, 'FEED_TITLE', 'X feed összefoglaló'),
    feedSubtitle: readString(
      env,
      'FEED_SUBTITLE',
      'Napi X lista összefoglalók a Grok Bottól',
    ),
    feedLimit: readInteger(env, 'FEED_LIMIT', 30, { min: 1, max: 100 }),
    feedToken: feedToken || null,
    cacheMaxAgeSeconds: 120,
  };
}

module.exports = {
  loadConfig,
};
