export function formatNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString() : 'N/A';
}

// Short from 10,000 on, as on the cards of the Homebridge UI: three long numbers do not fit on a phone
export function shortNumber(value, language) {
  return value.toLocaleString(language, value < 10000 ? {} : { notation: 'compact', maximumSignificantDigits: 3 });
}

// "5 days ago", "17 months ago" or "2 years ago", always rounded down, as in the Homebridge UI
export function describeAge(date, language, now = new Date()) {
  const then = new Date(date);
  const days = Math.floor((now - then) / (24 * 60 * 60 * 1000));
  const months = (now.getUTCFullYear() - then.getUTCFullYear()) * 12 + now.getUTCMonth() - then.getUTCMonth()
    - (now.getUTCDate() < then.getUTCDate() ? 1 : 0);
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'always' });
  if (months >= 24) return format.format(-Math.floor(months / 12), 'year');
  return months >= 1 ? format.format(-months, 'month') : format.format(-Math.max(1, days), 'day');
}
