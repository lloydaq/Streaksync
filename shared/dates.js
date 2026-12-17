// shared/dates.js
// Day maths used by BOTH the server and the React client (Module 1: functions, variables, objects).
// Every day is a 'YYYY-MM-DD' string in the user's own time zone. We add days with UTC
// arithmetic, so daylight saving and the server's location can never shift a day.
// Strings in this format sort correctly, so '2026-12-09' < '2026-12-16' is true.

const DAY = 86_400_000;
const toMs = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (d, n) => fromMs(toMs(d) + n * DAY);
export const weekday = (d) => new Date(toMs(d)).getUTCDay(); // 0 = Sunday
export const daysBetween = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);

// Today's date in a given IANA time zone, for example 'Asia/Kolkata'.
export function todayIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// The hour (0-23) right now in a time zone, used for "Good morning / evening".
export function hourIn(timeZone, now = new Date()) {
  const h = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now);
  return Number(h);
}

// True for a real calendar day such as '2026-12-16'. '2026-13-01' and '2026-02-30' are false.
export function isLocalDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const daysInYear = (year) => (new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365);

// "Thu, Dec 17, 2026" built from a date string, never a guessed weekday.
export function formatLong(d) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  }).format(new Date(toMs(d)));
}

export function formatShort(d) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(toMs(d)));
}
