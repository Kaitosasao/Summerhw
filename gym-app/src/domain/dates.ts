import type { DayKey, Timestamp, Weekday } from './types';

/**
 * Calendar days are plain 'YYYY-MM-DD' strings in the user's own time zone.
 * Arithmetic goes through UTC so daylight saving can't shift a day.
 */

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Local calendar day of a moment. */
export function dayKey(at: Timestamp | Date = Date.now()): DayKey {
  const d = at instanceof Date ? at : new Date(at);
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parts(day: DayKey): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

function utcMs(day: DayKey): number {
  const [y, m, d] = parts(day);
  return Date.UTC(y, m - 1, d);
}

/** True for a real date in YYYY-MM-DD form. */
export function isDayKey(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  return new Date(utcMs(text)).toISOString().slice(0, 10) === text;
}

/** Local noon, safe to hand to date formatters. */
export function dayToDate(day: DayKey): Date {
  const [y, m, d] = parts(day);
  return new Date(y, m - 1, d, 12);
}

export function addDays(day: DayKey, days: number): DayKey {
  return new Date(utcMs(day) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`; negative if `to` is earlier. */
export function daysBetween(from: DayKey, to: DayKey): number {
  return Math.round((utcMs(to) - utcMs(from)) / 86_400_000);
}

export function weekdayOf(day: DayKey): Weekday {
  return new Date(utcMs(day)).getUTCDay() as Weekday;
}

export function startOfWeek(day: DayKey, weekStartsOn: 0 | 1): DayKey {
  return addDays(day, -((weekdayOf(day) - weekStartsOn + 7) % 7));
}

/** The seven weekdays in the user's order. */
export function weekOrder(weekStartsOn: 0 | 1): Weekday[] {
  return Array.from({ length: 7 }, (_, i) => ((i + weekStartsOn) % 7) as Weekday);
}

/** 'YYYY-MM' */
export function monthKey(day: DayKey): string {
  return day.slice(0, 7);
}

export function addMonths(month: string, count: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1 + count, 1));
  return d.toISOString().slice(0, 7);
}

export function firstDayOfMonth(month: string): DayKey {
  return `${month}-01`;
}

export function lastDayOfMonth(month: string): DayKey {
  return addDays(firstDayOfMonth(addMonths(month, 1)), -1);
}

const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(undefined, options);
    cache.set(key, f);
  }
  return f;
}

export type DayStyle = 'short' | 'medium' | 'long' | 'weekday' | 'weekdayShort' | 'numeric';

const DAY_STYLES: Record<DayStyle, Intl.DateTimeFormatOptions> = {
  short: { day: 'numeric', month: 'short' },
  medium: { weekday: 'short', day: 'numeric', month: 'short' },
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  weekday: { weekday: 'long' },
  weekdayShort: { weekday: 'short' },
  numeric: { day: 'numeric', month: 'short', year: 'numeric' },
};

export function formatDay(day: DayKey, style: DayStyle = 'medium'): string {
  return fmt(DAY_STYLES[style]).format(dayToDate(day));
}

/** "Today", "Yesterday", "3 days ago", then a date. Adds the year if it isn't this year. */
export function relativeDay(day: DayKey, today: DayKey = dayKey()): string {
  const ago = daysBetween(day, today);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  if (ago === -1) return 'Tomorrow';
  if (ago > 1 && ago < 7) return `${ago} days ago`;
  return formatDay(day, day.slice(0, 4) === today.slice(0, 4) ? 'medium' : 'numeric');
}

export function relativeDayInText(day: DayKey, today: DayKey = dayKey()): string {
  return relativeDay(day, today).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase());
}

export function formatMonth(month: string): string {
  return fmt({ month: 'long', year: 'numeric' }).format(dayToDate(`${month}-15`));
}

export function formatTime(at: Timestamp): string {
  return fmt({ hour: 'numeric', minute: '2-digit' }).format(new Date(at));
}

/** Name of a weekday number, e.g. "Mon". */
export function weekdayName(weekday: Weekday, style: 'short' | 'long' | 'narrow' = 'short'): string {
  // 2023-01-01 was a Sunday.
  return fmt({ weekday: style }).format(new Date(2023, 0, 1 + weekday, 12));
}

/** Moment for a local day and clock time ("18:30"). */
export function timestampAt(day: DayKey, time: string): Timestamp {
  const [y, m, d] = parts(day);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh ?? 0, mm ?? 0).getTime();
}

/** "18:30" for a time input. */
export function timeInputValue(at: Timestamp): string {
  const d = new Date(at);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
