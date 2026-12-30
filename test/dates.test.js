'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  mysqlDateTimeToDate,
  formatRfc3339,
  formatRfc822,
  assertValidTimeZone,
} = require('../src/dates');

describe('dates', () => {
  it('interprets MySQL DATETIME as UTC by default', () => {
    const date = mysqlDateTimeToDate('2026-12-30 07:11:00', 'UTC');
    assert.equal(date.toISOString(), '2026-12-30T07:11:00.000Z');
    assert.equal(formatRfc3339(date, 'UTC'), '2026-12-30T07:11:00+00:00');
    assert.equal(formatRfc822(date, 'UTC'), 'Wed, 30 Dec 2026 07:11:00 +0000');
  });

  it('keeps UTC interpretation stable across winter and summer wall clocks', () => {
    const winter = mysqlDateTimeToDate('2026-12-30 07:11:00', 'UTC');
    const summer = mysqlDateTimeToDate('2026-07-15 08:00:00', 'UTC');
    assert.equal(winter.toISOString(), '2026-12-30T07:11:00.000Z');
    assert.equal(summer.toISOString(), '2026-07-15T08:00:00.000Z');
    assert.equal(formatRfc3339(summer, 'UTC'), '2026-07-15T08:00:00+00:00');
  });

  it('honors a Europe/Budapest override for winter DATETIME values', () => {
    const date = mysqlDateTimeToDate('2026-12-30 07:11:00', 'Europe/Budapest');
    assert.equal(date.toISOString(), '2026-12-30T06:11:00.000Z');
    assert.equal(formatRfc3339(date, 'Europe/Budapest'), '2026-12-30T07:11:00+01:00');
    assert.equal(formatRfc822(date, 'Europe/Budapest'), 'Wed, 30 Dec 2026 07:11:00 +0100');
  });

  it('honors a Europe/Budapest override for summer DATETIME values', () => {
    const date = mysqlDateTimeToDate('2026-07-15 08:00:00', 'Europe/Budapest');
    assert.equal(date.toISOString(), '2026-07-15T06:00:00.000Z');
    assert.equal(formatRfc3339(date, 'Europe/Budapest'), '2026-07-15T08:00:00+02:00');
  });

  it('accepts UTC as a valid DB_TIMEZONE', () => {
    assert.doesNotThrow(() => assertValidTimeZone('UTC'));
  });

  it('rejects an invalid timezone name', () => {
    assert.throws(() => assertValidTimeZone('Not/AZone'), /Invalid DB_TIMEZONE/);
  });
});
