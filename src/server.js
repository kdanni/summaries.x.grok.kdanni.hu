'use strict';

const crypto = require('node:crypto');
const http = require('node:http');
const { URL } = require('node:url');
const { buildAtomFeed, buildRssFeed, buildIndexHtml } = require('./feed');
const { formatHttpDate } = require('./dates');

function hashToken(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function tokensMatch(provided, expected) {
  if (!expected) {
    return true;
  }
  if (provided == null || provided === '') {
    return false;
  }
  return crypto.timingSafeEqual(hashToken(provided), hashToken(expected));
}

function etagFor(body) {
  const digest = crypto.createHash('sha256').update(body, 'utf8').digest('hex');
  return `"${digest}"`;
}

function normalizeEtag(value) {
  return String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function isNotModified(req, etag, lastModified) {
  const inm = req.headers['if-none-match'];
  if (inm) {
    if (inm.trim() === '*') {
      return true;
    }
    return normalizeEtag(inm).includes(etag);
  }

  const ims = req.headers['if-modified-since'];
  if (ims && lastModified) {
    const since = Date.parse(ims);
    if (!Number.isNaN(since)) {
      return Math.floor(lastModified.getTime() / 1000) <= Math.floor(since / 1000);
    }
  }
  return false;
}

function send(res, status, headers, body, method) {
  const payload = body == null ? '' : body;
  const buffer = Buffer.from(payload, 'utf8');
  res.writeHead(status, {
    ...headers,
    'Content-Length': buffer.length,
  });
  if (method === 'HEAD') {
    res.end();
    return;
  }
  res.end(buffer);
}

function cacheControl(config) {
  const scope = config.feedToken ? 'private' : 'public';
  return `${scope}, max-age=${config.cacheMaxAgeSeconds}, must-revalidate`;
}

function createServer({ config, repository, logger = console }) {
  async function handleFeed(req, res, builder) {
    const rows = await repository.fetchSummaries();
    const feed = builder(rows, config);
    const etag = etagFor(feed.body);
    const headers = {
      'Content-Type': feed.contentType,
      ETag: etag,
      'Last-Modified': formatHttpDate(feed.lastModified),
      'Cache-Control': cacheControl(config),
      'X-Content-Type-Options': 'nosniff',
    };

    if (isNotModified(req, etag, feed.lastModified)) {
      res.writeHead(304, headers);
      res.end();
      return;
    }

    send(res, 200, headers, feed.body, req.method);
  }

  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    try {
      if (method !== 'GET' && method !== 'HEAD') {
        send(
          res,
          405,
          { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' },
          'Method Not Allowed\n',
          method,
        );
        return;
      }

      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname.replace(/\/+$/, '') || '/';

      if (pathname === '/health') {
        try {
          await repository.ping();
          send(
            res,
            200,
            {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
            },
            `${JSON.stringify({ status: 'ok', database: 'up' })}\n`,
            method,
          );
        } catch (error) {
          logger.error('Health check failed:', error && error.code ? error.code : 'db_error');
          send(
            res,
            503,
            {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
            },
            `${JSON.stringify({ status: 'error', database: 'down' })}\n`,
            method,
          );
        }
        return;
      }

      const feedPaths = new Set(['/atom.xml', '/feed.xml', '/rss.xml']);
      if (feedPaths.has(pathname) && !tokensMatch(url.searchParams.get('token'), config.feedToken)) {
        send(
          res,
          401,
          {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'WWW-Authenticate': 'FeedToken realm="summaries"',
          },
          'Unauthorized\n',
          method,
        );
        return;
      }

      if (pathname === '/') {
        send(
          res,
          200,
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
          buildIndexHtml(config),
          method,
        );
        return;
      }

      if (pathname === '/atom.xml' || pathname === '/feed.xml') {
        await handleFeed(req, res, (rows, feedConfig) =>
          buildAtomFeed(rows, feedConfig, { selfPath: pathname }),
        );
        return;
      }

      if (pathname === '/rss.xml') {
        await handleFeed(req, res, buildRssFeed);
        return;
      }

      send(
        res,
        404,
        { 'Content-Type': 'text/plain; charset=utf-8' },
        'Not Found\n',
        method,
      );
    } catch (error) {
      logger.error('Request failed:', error && error.code ? error.code : 'internal_error');
      if (!res.headersSent) {
        send(
          res,
          503,
          {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
          },
          'Feed temporarily unavailable\n',
          method,
        );
      } else {
        res.end();
      }
    }
  });

  return server;
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => {
      server.off('error', reject);
      resolve(server.address());
    });
  });
}

module.exports = {
  createServer,
  listen,
  tokensMatch,
  etagFor,
};
