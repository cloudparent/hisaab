/** Dates are plain YYYY-MM-DD strings in Indian time, so nothing shifts with the server's timezone. */
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Moves by whole months, clamping to the last day (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12), month = index - year * 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${pad(month + 1)}-${pad(Math.min(d, last))}`;
}
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;

/** The next time a given day of the month comes round, today included. */
export function nextOccurrence(day: number, from: string): string {
  const candidate = `${from.slice(0, 7)}-${pad(day)}`;
  return candidate >= from ? candidate : addMonths(candidate, 1);
}

export function isDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...o });
const utc = (s: string) => new Date(`${s}T00:00:00Z`);
export const showDate = (s: string) => fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(utc(s));
export const monthName = (s: string) => fmt({ month: 'long' }).format(utc(s));
export const monthShort = (s: string) => fmt({ month: 'short' }).format(utc(s));
