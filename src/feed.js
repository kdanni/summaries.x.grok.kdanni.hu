'use strict';

const { escapeXml, cdata, splitCategories } = require('./xml');
const { mysqlDateTimeToDate, formatRfc3339, formatRfc822 } = require('./dates');

const EMPTY_FEED_UPDATED = new Date('1970-01-01T00:00:00Z');

function entryDates(row, timeZone) {
  const published = mysqlDateTimeToDate(row.published_at, timeZone) || EMPTY_FEED_UPDATED;
  const updated = mysqlDateTimeToDate(row.updated_at, timeZone) || published;
  return { published, updated };
}

function latestUpdated(rows, timeZone) {
  let latest = null;
  for (const row of rows) {
    const { updated } = entryDates(row, timeZone);
    if (!latest || updated > latest) {
      latest = updated;
    }
  }
  return latest || EMPTY_FEED_UPDATED;
}

function entryLink(row, fallback) {
  const link = row.link == null ? '' : String(row.link).trim();
  return link || fallback;
}

function entrySummary(row) {
  if (row.summary != null && String(row.summary).trim() !== '') {
    return String(row.summary);
  }
  return String(row.title || '');
}

function entryContentHtml(row) {
  if (row.content_html != null && String(row.content_html).trim() !== '') {
    return String(row.content_html);
  }
  return `<p>${escapeXml(entrySummary(row))}</p>`;
}

function categoriesFor(row) {
  const categories = splitCategories(row.categories);
  if (row.period_slot) {
    categories.push(String(row.period_slot));
  }
  return categories;
}

function buildAtomFeed(rows, config, { selfPath = '/atom.xml' } = {}) {
  const timeZone = config.db.timezone;
  const updated = latestUpdated(rows, timeZone);
  const selfUrl = `${config.feedBaseUrl}${selfPath}`;
  const homeUrl = `${config.feedBaseUrl}/`;
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="hu">',
    `  <title>${escapeXml(config.feedTitle)}</title>`,
    `  <subtitle>${escapeXml(config.feedSubtitle)}</subtitle>`,
    `  <link href="${escapeXml(selfUrl)}" rel="self" type="application/atom+xml"/>`,
    `  <link href="${escapeXml(homeUrl)}" rel="alternate" type="text/html"/>`,
    `  <id>${escapeXml(`${config.feedBaseUrl}/`)}</id>`,
    `  <updated>${formatRfc3339(updated, timeZone)}</updated>`,
    '  <author>',
    '    <name>Grok Bot</name>',
    '  </author>',
    '  <generator>summaries.x.grok.kdanni.hu</generator>',
  ];

  for (const row of rows) {
    const dates = entryDates(row, timeZone);
    const link = entryLink(row, homeUrl);
    lines.push('  <entry>');
    lines.push(`    <title type="text">${escapeXml(row.title || '')}</title>`);
    lines.push(`    <id>${escapeXml(row.guid || `urn:grokbot:x-summary:${row.id}`)}</id>`);
    lines.push(`    <updated>${formatRfc3339(dates.updated, timeZone)}</updated>`);
    lines.push(`    <published>${formatRfc3339(dates.published, timeZone)}</published>`);
    lines.push(`    <link href="${escapeXml(link)}" rel="alternate"/>`);
    lines.push('    <author>');
    lines.push(`      <name>${escapeXml(row.author || 'Grok Bot')}</name>`);
    lines.push('    </author>');
    for (const category of categoriesFor(row)) {
      lines.push(`    <category term="${escapeXml(category)}"/>`);
    }
    lines.push(`    <summary type="text">${escapeXml(entrySummary(row))}</summary>`);
    lines.push(`    <content type="html">${escapeXml(entryContentHtml(row))}</content>`);
    lines.push('  </entry>');
  }

  lines.push('</feed>');
  lines.push('');
  return {
    body: lines.join('\n'),
    lastModified: updated,
    contentType: 'application/atom+xml; charset=utf-8',
  };
}

function buildRssFeed(rows, config) {
  const timeZone = config.db.timezone;
  const updated = latestUpdated(rows, timeZone);
  const selfUrl = `${config.feedBaseUrl}/rss.xml`;
  const homeUrl = `${config.feedBaseUrl}/`;
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    `    <title>${escapeXml(config.feedTitle)}</title>`,
    `    <link>${escapeXml(homeUrl)}</link>`,
    `    <description>${escapeXml(config.feedSubtitle)}</description>`,
    '    <language>hu</language>',
    `    <lastBuildDate>${formatRfc822(updated, timeZone)}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml"/>`,
    '    <generator>summaries.x.grok.kdanni.hu</generator>',
  ];

  for (const row of rows) {
    const dates = entryDates(row, timeZone);
    const link = entryLink(row, homeUrl);
    lines.push('    <item>');
    lines.push(`      <title>${escapeXml(row.title || '')}</title>`);
    lines.push(`      <link>${escapeXml(link)}</link>`);
    lines.push(
      `      <guid isPermaLink="false">${escapeXml(row.guid || `urn:grokbot:x-summary:${row.id}`)}</guid>`,
    );
    lines.push(`      <pubDate>${formatRfc822(dates.published, timeZone)}</pubDate>`);
    lines.push(`      <dc:creator>${escapeXml(row.author || 'Grok Bot')}</dc:creator>`);
    for (const category of categoriesFor(row)) {
      lines.push(`      <category>${escapeXml(category)}</category>`);
    }
    lines.push(`      <description>${escapeXml(entrySummary(row))}</description>`);
    lines.push(`      <content:encoded>${cdata(entryContentHtml(row))}</content:encoded>`);
    lines.push('    </item>');
  }

  lines.push('  </channel>');
  lines.push('</rss>');
  lines.push('');
  return {
    body: lines.join('\n'),
    lastModified: updated,
    contentType: 'application/rss+xml; charset=utf-8',
  };
}

function buildIndexHtml(config) {
  const tokenHint = config.feedToken
    ? '<p>A feed URL-ekhez a <code>?token=…</code> query paraméter szükséges.</p>'
    : '';
  return `<!DOCTYPE html>
<html lang="hu">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeXml(config.feedTitle)}</title>
  <style>
    body { font-family: Georgia, serif; max-width: 40rem; margin: 3rem auto; padding: 0 1.25rem; line-height: 1.5; color: #1b1b1b; }
    a { color: #0b57d0; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    li { margin: 0.35rem 0; }
  </style>
</head>
<body>
  <h1>${escapeXml(config.feedTitle)}</h1>
  <p>${escapeXml(config.feedSubtitle)}</p>
  ${tokenHint}
  <ul>
    <li><a href="/atom.xml">Atom 1.0</a> — <code>/atom.xml</code> (ajánlott FreshRSS-hez)</li>
    <li><a href="/feed.xml">Atom 1.0</a> — <code>/feed.xml</code></li>
    <li><a href="/rss.xml">RSS 2.0</a> — <code>/rss.xml</code></li>
    <li><a href="/health">Állapot</a> — <code>/health</code></li>
  </ul>
</body>
</html>
`;
}

module.exports = {
  EMPTY_FEED_UPDATED,
  latestUpdated,
  buildAtomFeed,
  buildRssFeed,
  buildIndexHtml,
};
