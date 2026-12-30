'use strict';

const MYSQL_DATETIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;

function pad(value, width = 2) {
  return String(value).padStart(width, '0');
}

function parseMysqlDateTime(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return {
      year: value.getUTCFullYear(),
      month: value.getUTCMonth() + 1,
      day: value.getUTCDate(),
      hour: value.getUTCHours(),
      minute: value.getUTCMinutes(),
      second: value.getUTCSeconds(),
    };
  }

  const match = MYSQL_DATETIME.exec(String(value || '').trim());
  if (!match) {
    return null;
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6]),
  };
}

function getTimeZoneOffsetMs(utcDate, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(utcDate).map((part) => [part.type, part.value]),
  );
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return asUtc - utcDate.getTime();
}

function wallTimeInZoneToDate(parts, timeZone) {
  const utcGuess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  let instant = utcGuess;
  for (let i = 0; i < 3; i += 1) {
    const offset = getTimeZoneOffsetMs(new Date(instant), timeZone);
    instant = utcGuess - offset;
  }
  return new Date(instant);
}

function mysqlDateTimeToDate(value, timeZone) {
  const parts = parseMysqlDateTime(value);
  if (!parts) {
    return null;
  }
  return wallTimeInZoneToDate(parts, timeZone);
}

function zonedParts(date, timeZone) {
  const offsetMs = getTimeZoneOffsetMs(date, timeZone);
  const local = new Date(date.getTime() + offsetMs);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
    hour: local.getUTCHours(),
    minute: local.getUTCMinutes(),
    second: local.getUTCSeconds(),
    offsetMs,
  };
}

function formatOffset(offsetMs, separator) {
  const sign = offsetMs >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMs);
  const hours = Math.floor(abs / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  return `${sign}${pad(hours)}${separator}${pad(minutes)}`;
}

function formatRfc3339(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return (
    `${parts.year}-${pad(parts.month)}-${pad(parts.day)}` +
    `T${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}` +
    formatOffset(parts.offsetMs, ':')
  );
}

const RFC822_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const RFC822_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatRfc822(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  const weekday = RFC822_DAYS[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
  return (
    `${weekday}, ${pad(parts.day)} ${RFC822_MONTHS[parts.month - 1]} ${parts.year} ` +
    `${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)} ` +
    formatOffset(parts.offsetMs, '')
  );
}

function formatHttpDate(date) {
  return date.toUTCString();
}

function assertValidTimeZone(timeZone) {
  try {
    Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
  } catch {
    throw new Error(`Invalid DB_TIMEZONE: ${timeZone}`);
  }
}

module.exports = {
  parseMysqlDateTime,
  mysqlDateTimeToDate,
  formatRfc3339,
  formatRfc822,
  formatHttpDate,
  assertValidTimeZone,
};
