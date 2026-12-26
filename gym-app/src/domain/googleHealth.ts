import { dayKey } from './dates';
import type { HeartSample } from './heart';
import type { DayKey } from './types';

/**
 * Turns Google Health's answers into the app's own numbers. Everything is
 * checked on the way in: a point that looks wrong is skipped, never guessed.
 * Field names are from Google's published description of the API.
 */

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === 'object' && v !== null ? (v as Json) : {});

/** Google writes whole numbers as text ("57"). Returns null outside a believable range. */
function num(v: unknown, min: number, max: number): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

function civilDay(v: unknown): DayKey | null {
  const { year, month, day } = obj(v);
  if (typeof year !== 'number' || typeof month !== 'number' || typeof day !== 'number') return null;
  if (year < 2000 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function time(v: unknown): number | null {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
}

/** The calendar day where the person was, from Google's own date or the time and its offset. */
function localDay(civil: unknown, at: unknown, offset: unknown): DayKey | null {
  const day = civilDay(obj(civil).date);
  if (day) return day;
  const t = time(at);
  if (t === null) return null;
  const seconds = typeof offset === 'string' ? /^(-?\d+(?:\.\d+)?)s$/.exec(offset) : null;
  return seconds ? new Date(t + Number(seconds[1]) * 1000).toISOString().slice(0, 10) : dayKey(t);
}

export function parseRestingHr(points: readonly unknown[]): Map<DayKey, number> {
  const out = new Map<DayKey, number>();
  for (const p of points) {
    const r = obj(obj(p).dailyRestingHeartRate);
    const day = civilDay(r.date);
    const bpm = num(r.beatsPerMinute, 25, 200);
    if (day && bpm !== null && !out.has(day)) out.set(day, bpm);
  }
  return out;
}

export function parseHrv(points: readonly unknown[]): Map<DayKey, number> {
  const out = new Map<DayKey, number>();
  for (const p of points) {
    const r = obj(obj(p).dailyHeartRateVariability);
    const day = civilDay(r.date);
    const ms = num(r.averageHeartRateVariabilityMilliseconds, 1, 400);
    if (day && ms !== null && !out.has(day)) out.set(day, Math.round(ms * 10) / 10);
  }
  return out;
}

/** Minutes asleep per day, counted on the day of waking up. Naps only count if there's nothing else. */
export function parseSleep(points: readonly unknown[]): Map<DayKey, number> {
  const best = new Map<DayKey, { rank: number; minutes: number }>();
  for (const p of points) {
    const s = obj(obj(p).sleep);
    const interval = obj(s.interval);
    const day = localDay(interval.civilEndTime, interval.endTime, interval.endUtcOffset);
    const minutes = num(obj(s.summary).minutesAsleep, 1, 1440);
    if (!day || minutes === null) continue;
    const { mainSleep, nap } = obj(s.metadata);
    const rank = mainSleep === true ? 2 : nap === true ? 0 : 1;
    const known = best.get(day);
    if (!known || rank > known.rank || (rank === known.rank && minutes > known.minutes)) best.set(day, { rank, minutes });
  }
  return new Map([...best].map(([day, b]) => [day, Math.round(b.minutes)]));
}

/** Body weight in kg, the last one of each day. */
export function parseWeights(points: readonly unknown[]): Map<DayKey, number> {
  const best = new Map<DayKey, { at: number; kg: number }>();
  for (const p of points) {
    const w = obj(obj(p).weight);
    const sample = obj(w.sampleTime);
    const at = time(sample.physicalTime);
    const day = localDay(sample.civilTime, sample.physicalTime, sample.utcOffset);
    const grams = num(w.weightGrams, 20_000, 400_000);
    if (!day || at === null || grams === null) continue;
    const known = best.get(day);
    if (!known || at > known.at) best.set(day, { at, kg: grams / 1000 });
  }
  return new Map([...best].map(([day, b]) => [day, b.kg]));
}

export function parseHeart(points: readonly unknown[]): HeartSample[] {
  return points
    .flatMap((p): HeartSample[] => {
      const h = obj(obj(p).heartRate);
      const at = time(obj(h.sampleTime).physicalTime);
      const bpm = num(h.beatsPerMinute, 25, 240);
      return at !== null && bpm !== null ? [{ at, bpm }] : [];
    })
    .sort((a, b) => a.at - b.at);
}
