'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { buildAtomFeed, buildRssFeed } = require('../src/feed');
const { sampleRow, testConfig } = require('./helpers');

describe('Atom feed', () => {
  it('renders a valid Atom 1.0 document with escaped HTML content', () => {
    const feed = buildAtomFeed([sampleRow], testConfig());
    assert.equal(feed.contentType, 'application/atom+xml; charset=utf-8');
    assert.match(feed.body, /<feed xmlns="http:\/\/www.w3.org\/2005\/Atom" xml:lang="hu">/);
    assert.match(feed.body, /<id>urn:grokbot:x-summary:2026-12-30-morning<\/id>/);
    assert.match(feed.body, /<title type="text">X feed összefoglaló — 2026\. dec\. 30\. reggel<\/title>/);
    assert.match(feed.body, /<published>2026-12-30T07:11:00\+00:00<\/published>/);
    assert.match(feed.body, /<updated>2026-12-30T17:20:49\+00:00<\/updated>/);
    assert.match(feed.body, /<category term="AI"\/>/);
    assert.match(feed.body, /<category term="Közgazdaság \/ Befektetés"\/>/);
    assert.match(feed.body, /<category term="IT \/ Tech"\/>/);
    assert.match(feed.body, /<category term="morning"\/>/);
    assert.match(
      feed.body,
      /<content type="html">&lt;p&gt;Az esti összefoglaló óta ezek az említésre méltó új posztok jöttek a listákról\.&lt;\/p&gt;/,
    );
    assert.match(feed.body, /<link href="https:\/\/x.com" rel="alternate"\/>/);
    assert.match(feed.body, /<link href="https:\/\/summaries\.x\.grok\.kdanni\.hu\/atom\.xml" rel="self"/);
    assert.equal(feed.lastModified.toISOString(), '2026-12-30T17:20:49.000Z');

    const alternate = buildAtomFeed([sampleRow], testConfig(), { selfPath: '/feed.xml' });
    assert.match(alternate.body, /<link href="https:\/\/summaries\.x\.grok\.kdanni\.hu\/feed\.xml" rel="self"/);
  });

  it('escapes markup in titles and handles null optional fields', () => {
    const feed = buildAtomFeed(
      [
        {
          ...sampleRow,
          title: 'Cím <script> & "idézet"',
          summary: null,
          link: null,
          categories: null,
          content_html: '<p>Biztonságos & tiszta</p>',
        },
      ],
      testConfig(),
    );
    assert.match(feed.body, /<title type="text">Cím &lt;script&gt; &amp; &quot;idézet&quot;<\/title>/);
    assert.match(feed.body, /<summary type="text">Cím &lt;script&gt; &amp; &quot;idézet&quot;<\/summary>/);
    assert.match(feed.body, /<link href="https:\/\/summaries\.x\.grok\.kdanni\.hu\/" rel="alternate"\/>/);
    assert.doesNotMatch(feed.body, /<category term="AI"\/>/);
    assert.match(feed.body, /<content type="html">&lt;p&gt;Biztonságos &amp; tiszta&lt;\/p&gt;<\/content>/);
  });

  it('returns a valid empty Atom feed', () => {
    const feed = buildAtomFeed([], testConfig());
    assert.match(feed.body, /<feed xmlns="http:\/\/www.w3.org\/2005\/Atom"/);
    assert.match(feed.body, /<updated>1970-01-01T00:00:00\+00:00<\/updated>/);
    assert.doesNotMatch(feed.body, /<entry>/);
    assert.equal(feed.lastModified.toISOString(), '1970-01-01T00:00:00.000Z');
  });
});

describe('RSS feed', () => {
  it('renders RSS 2.0 with guid, categories and HTML content', () => {
    const feed = buildRssFeed([sampleRow], testConfig());
    assert.equal(feed.contentType, 'application/rss+xml; charset=utf-8');
    assert.match(feed.body, /<rss version="2.0"/);
    assert.match(feed.body, /<guid isPermaLink="false">urn:grokbot:x-summary:2026-12-30-morning<\/guid>/);
    assert.match(feed.body, /<pubDate>Wed, 30 Dec 2026 07:11:00 \+0000<\/pubDate>/);
    assert.match(feed.body, /<category>Közgazdaság \/ Befektetés<\/category>/);
    assert.match(feed.body, /<content:encoded><!\[CDATA\[<p>Az esti összefoglaló óta/);
  });

  it('returns a valid empty RSS channel', () => {
    const feed = buildRssFeed([], testConfig());
    assert.match(feed.body, /<channel>/);
    assert.doesNotMatch(feed.body, /<item>/);
  });
});

describe('timezone overrides in feeds', () => {
  it('renders Atom and RSS timestamps in UTC by default', () => {
    const atom = buildAtomFeed([sampleRow], testConfig());
    const rss = buildRssFeed([sampleRow], testConfig());
    assert.match(atom.body, /<published>2026-12-30T07:11:00\+00:00<\/published>/);
    assert.match(rss.body, /<pubDate>Wed, 30 Dec 2026 07:11:00 \+0000<\/pubDate>/);
  });

  it('applies a custom IANA DB_TIMEZONE override', () => {
    const config = testConfig({ db: { timezone: 'Europe/Budapest' } });
    const atom = buildAtomFeed([sampleRow], config);
    const rss = buildRssFeed([sampleRow], config);
    assert.match(atom.body, /<published>2026-12-30T07:11:00\+01:00<\/published>/);
    assert.match(atom.body, /<updated>2026-12-30T17:20:49\+01:00<\/updated>/);
    assert.equal(atom.lastModified.toISOString(), '2026-12-30T16:20:49.000Z');
    assert.match(rss.body, /<pubDate>Wed, 30 Dec 2026 07:11:00 \+0100<\/pubDate>/);
  });
});
