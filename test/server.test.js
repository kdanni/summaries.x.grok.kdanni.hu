'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');
const { sampleRow, testConfig, createFakeRepository, withServer } = require('./helpers');

const silentLogger = { error() {} };

describe('HTTP endpoints', () => {
  it('serves Atom, RSS, the index page and health', async () => {
    const server = createServer({
      config: testConfig(),
      repository: createFakeRepository(),
      logger: silentLogger,
    });

    await withServer(server, async (baseUrl) => {
      const atom = await fetch(`${baseUrl}/atom.xml`);
      assert.equal(atom.status, 200);
      assert.equal(atom.headers.get('content-type'), 'application/atom+xml; charset=utf-8');
      assert.match(await atom.text(), /X feed összefoglaló — 2026\. dec\. 30\. reggel/);

      const feed = await fetch(`${baseUrl}/feed.xml`);
      assert.equal(feed.status, 200);
      assert.match(await feed.text(), /<feed xmlns="http:\/\/www.w3.org\/2005\/Atom"/);

      const rss = await fetch(`${baseUrl}/rss.xml`);
      assert.equal(rss.status, 200);
      assert.equal(rss.headers.get('content-type'), 'application/rss+xml; charset=utf-8');
      assert.match(await rss.text(), /<rss version="2.0"/);

      const index = await fetch(`${baseUrl}/`);
      assert.equal(index.status, 200);
      assert.match(await index.text(), /\/atom\.xml/);

      const health = await fetch(`${baseUrl}/health`);
      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { status: 'ok', database: 'up' });
    });
  });

  it('returns 304 for matching ETag and If-Modified-Since', async () => {
    const server = createServer({
      config: testConfig(),
      repository: createFakeRepository(),
      logger: silentLogger,
    });

    await withServer(server, async (baseUrl) => {
      const first = await fetch(`${baseUrl}/atom.xml`);
      const etag = first.headers.get('etag');
      const lastModified = first.headers.get('last-modified');
      assert.ok(etag);
      assert.ok(lastModified);
      assert.equal(first.headers.get('cache-control'), 'public, max-age=120, must-revalidate');

      const cached = await fetch(`${baseUrl}/atom.xml`, {
        headers: { 'If-None-Match': etag },
      });
      assert.equal(cached.status, 304);
      assert.equal(await cached.text(), '');

      const unmodified = await fetch(`${baseUrl}/atom.xml`, {
        headers: { 'If-Modified-Since': lastModified },
      });
      assert.equal(unmodified.status, 304);
    });
  });

  it('protects feed URLs when FEED_TOKEN is set', async () => {
    const server = createServer({
      config: testConfig({ feedToken: 'titkos-token' }),
      repository: createFakeRepository(),
      logger: silentLogger,
    });

    await withServer(server, async (baseUrl) => {
      const denied = await fetch(`${baseUrl}/atom.xml`);
      assert.equal(denied.status, 401);

      const allowed = await fetch(`${baseUrl}/atom.xml?token=titkos-token`);
      assert.equal(allowed.status, 200);
      assert.equal(allowed.headers.get('cache-control'), 'private, max-age=120, must-revalidate');

      const health = await fetch(`${baseUrl}/health`);
      assert.equal(health.status, 200);
    });
  });

  it('serves an empty feed and reports database failures without leaking details', async () => {
    const emptyServer = createServer({
      config: testConfig(),
      repository: createFakeRepository({ rows: [] }),
      logger: silentLogger,
    });

    await withServer(emptyServer, async (baseUrl) => {
      const atom = await fetch(`${baseUrl}/atom.xml`);
      assert.equal(atom.status, 200);
      const body = await atom.text();
      assert.match(body, /<feed /);
      assert.doesNotMatch(body, /<entry>/);
    });

    const failingServer = createServer({
      config: testConfig(),
      repository: createFakeRepository({
        pingError: new Error('connect ECONNREFUSED 10.0.0.8:3306'),
        fetchError: new Error('Access denied for user feed'),
      }),
      logger: silentLogger,
    });

    await withServer(failingServer, async (baseUrl) => {
      const health = await fetch(`${baseUrl}/health`);
      assert.equal(health.status, 503);
      const healthBody = await health.text();
      assert.equal(healthBody.includes('ECONNREFUSED'), false);
      assert.deepEqual(JSON.parse(healthBody), { status: 'error', database: 'down' });

      const atom = await fetch(`${baseUrl}/atom.xml`);
      assert.equal(atom.status, 503);
      const atomBody = await atom.text();
      assert.equal(atomBody.includes('Access denied'), false);
      assert.match(atomBody, /Feed temporarily unavailable/);
    });
  });

  it('rejects unknown paths and unsupported methods', async () => {
    const server = createServer({
      config: testConfig(),
      repository: createFakeRepository({ rows: [sampleRow] }),
      logger: silentLogger,
    });

    await withServer(server, async (baseUrl) => {
      const missing = await fetch(`${baseUrl}/nincs-ilyen`);
      assert.equal(missing.status, 404);

      const posted = await fetch(`${baseUrl}/atom.xml`, { method: 'POST' });
      assert.equal(posted.status, 405);

      const head = await fetch(`${baseUrl}/atom.xml`, { method: 'HEAD' });
      assert.equal(head.status, 200);
      assert.equal(await head.text(), '');
      assert.ok(Number(head.headers.get('content-length')) > 0);
    });
  });
});
