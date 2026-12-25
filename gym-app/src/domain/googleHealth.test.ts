import { describe, expect, it } from 'vitest';
import { parseHeart, parseHrv, parseRestingHr, parseSleep, parseWeights } from './googleHealth';

const date = (year: number, month: number, day: number) => ({ year, month, day });
const night = (end: string, minutes: string, metadata: object = {}, extra: object = {}) => ({
  sleep: { interval: { endTime: end, endUtcOffset: '3600s', ...extra }, summary: { minutesAsleep: minutes }, metadata },
});

describe('reading Google Health', () => {
  it('reads whole numbers that arrive as text', () => {
    expect([...parseRestingHr([{ dailyRestingHeartRate: { beatsPerMinute: '57', date: date(2026, 12, 3) } }])]).toEqual([['2026-12-03', 57]]);
    expect([...parseHrv([{ dailyHeartRateVariability: { averageHeartRateVariabilityMilliseconds: 48.26, date: date(2026, 1, 9) } }])]).toEqual([['2026-01-09', 48.3]]);
  });
  it('skips anything that looks wrong', () => {
    const bad = [null, 5, {}, { dailyRestingHeartRate: null }, { dailyRestingHeartRate: { beatsPerMinute: 'x', date: date(2026, 1, 1) } },
      { dailyRestingHeartRate: { beatsPerMinute: '0', date: date(2026, 1, 1) } }, { dailyRestingHeartRate: { beatsPerMinute: '60', date: { year: 2026 } } }];
    expect(parseRestingHr(bad).size).toBe(0);
    expect(parseHeart([{ heartRate: { beatsPerMinute: '120', sampleTime: { physicalTime: 'later' } } }])).toEqual([]);
  });
  it('counts a night on the day of waking up, where the person was', () => {
    // 23:30 UTC is already the next day at +1 h.
    expect([...parseSleep([night('2026-12-03T23:30:00Z', '400')])]).toEqual([['2026-12-04', 400]]);
    const civil = { civilEndTime: { date: date(2026, 12, 9) } };
    expect([...parseSleep([night('2026-12-03T23:30:00Z', '400', {}, civil)])]).toEqual([['2026-12-09', 400]]);
  });
  it('prefers the main sleep and uses a nap only when there’s nothing else', () => {
    const nap = night('2026-12-04T14:00:00Z', '90', { nap: true });
    expect(parseSleep([nap]).get('2026-12-04')).toBe(90);
    expect(parseSleep([nap, night('2026-12-04T06:00:00Z', '50')]).get('2026-12-04')).toBe(50);
    expect(parseSleep([night('2026-12-04T06:00:00Z', '300', { mainSleep: true }), night('2026-12-04T08:00:00Z', '420')]).get('2026-12-04')).toBe(300);
  });
  it('keeps the last weigh-in of a day, in kg', () => {
    const w = (t: string, g: number) => ({ weight: { weightGrams: g, sampleTime: { physicalTime: t, utcOffset: '0s' } } });
    expect([...parseWeights([w('2026-12-04T20:00:00Z', 75500), w('2026-12-04T07:00:00Z', 75000), w('2026-12-04T21:00:00Z', 5)])]).toEqual([['2026-12-04', 75.5]]);
  });
  it('sorts heart rate by time', () => {
    const h = (t: string, b: string) => ({ heartRate: { beatsPerMinute: b, sampleTime: { physicalTime: t } } });
    expect(parseHeart([h('2026-12-04T10:00:05Z', '121'), h('2026-12-04T10:00:00Z', '120')]).map((s) => s.bpm)).toEqual([120, 121]);
  });
});
