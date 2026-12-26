import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  dayKey,
  daysBetween,
  isDayKey,
  lastDayOfMonth,
  relativeDay,
  startOfWeek,
  timeInputValue,
  timestampAt,
  weekdayOf,
  weekOrder,
} from './dates';
import { averageRpe, clampRpe, effortChoices, effortText } from './effort';
import { platesFor } from './plates';
import { defaultSettings, unitsForLocale, withUnits } from './settings';
import { changePerWeek, rollingAverage } from './trend';
import {
  displayToCm,
  displayToKg,
  cmToDisplay,
  formatClock,
  formatDistance,
  formatMinutes,
  formatWeight,
  heavier,
  kgToDisplay,
  parseNumber,
  sameWeight,
} from './units';

describe('units', () => {
  it('survives a thousand round trips without drifting', () => {
    let kg = displayToKg(135, 'imperial');
    let cm = displayToCm(15.5, 'imperial');
    for (let i = 0; i < 1000; i += 1) {
      kg = displayToKg(kgToDisplay(kg, 'imperial'), 'imperial');
      cm = displayToCm(cmToDisplay(cm, 'imperial'), 'imperial');
    }
    expect(formatWeight(kg, 'imperial')).toBe('135');
    expect(kg).toBeCloseTo(61.2349697, 6);
    expect(cm).toBeCloseTo(39.37, 6);
  });

  it('shows weights without needless zeros', () => {
    expect(formatWeight(60, 'metric')).toBe('60');
    expect(formatWeight(62.5, 'metric', true)).toBe('62.5 kg');
    expect(formatWeight(1.25, 'metric')).toBe('1.25');
    expect(formatWeight(-0.0001, 'metric')).toBe('0');
    expect(formatWeight(displayToKg(2.5, 'imperial'), 'imperial', true)).toBe('2.5 lb');
  });

  it('reads both decimal styles and rejects nonsense', () => {
    expect(parseNumber('62.5')).toBe(62.5);
    expect(parseNumber(' 62,5 ')).toBe(62.5);
    expect(parseNumber('62.')).toBe(62);
    expect(parseNumber('.5')).toBe(0.5);
    expect(parseNumber('-20')).toBe(-20);
    for (const bad of ['', '-', '.', 'abc', '1.2.3', '1e5', 'NaN', '6 0']) expect(parseNumber(bad)).toBeNull();
  });

  it('compares weights without float noise', () => {
    expect(sameWeight(0.1 + 0.2, 0.3)).toBe(true);
    expect(heavier(60.001, 60)).toBe(false);
    expect(heavier(60.5, 60)).toBe(true);
  });

  it('formats times and distances', () => {
    expect(formatClock(45)).toBe('0:45');
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(3753)).toBe('1:02:33');
    expect(formatClock(-5)).toBe('0:00');
    expect(formatMinutes(52.4)).toBe('52 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(65)).toBe('1 h 5 min');
    expect(formatDistance(5000, 'metric')).toBe('5 km');
  });
});

describe('dates', () => {
  it('uses the local day, also just after midnight', () => {
    expect(dayKey(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
    expect(dayKey(new Date(2026, 11, 31, 23, 55))).toBe('2026-12-31');
  });

  it('adds days across daylight saving and leap days', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(daysBetween('2026-04-01', '2026-03-01')).toBe(-31);
  });

  it('finds the start of the week for Monday and Sunday weeks', () => {
    expect(weekdayOf('2026-12-24')).toBe(4);
    expect(startOfWeek('2026-12-24', 1)).toBe('2026-12-21');
    expect(startOfWeek('2026-12-24', 0)).toBe('2026-12-20');
    expect(startOfWeek('2026-12-27', 1)).toBe('2026-12-21');
    expect(startOfWeek('2026-12-27', 0)).toBe('2026-12-27');
    expect(weekOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });

  it('knows real dates from fake ones', () => {
    expect(isDayKey('2026-02-28')).toBe(true);
    expect(isDayKey('2026-02-30')).toBe(false);
    expect(isDayKey('26-02-28')).toBe(false);
    expect(isDayKey('2026-13-01')).toBe(false);
  });

  it('handles months', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(lastDayOfMonth('2026-02')).toBe('2026-02-28');
    expect(lastDayOfMonth('2026-12')).toBe('2026-12-31');
  });

  it('turns a day and a clock time into a moment and back', () => {
    const at = timestampAt('2026-07-04', '18:30');
    expect(dayKey(at)).toBe('2026-07-04');
    expect(timeInputValue(at)).toBe('18:30');
  });

  it('says today and yesterday', () => {
    expect(relativeDay('2026-03-02', '2026-03-02')).toBe('Today');
    expect(relativeDay('2026-03-01', '2026-03-02')).toBe('Yesterday');
    expect(relativeDay('2026-02-26', '2026-03-02')).toBe('4 days ago');
    expect(relativeDay('2025-03-01', '2026-03-02')).toContain('2025');
  });
});

describe('effort', () => {
  it('stores RIR as RPE', () => {
    expect(effortText(8, 'rir')).toBe('RIR 2');
    expect(effortText(8, 'rpe')).toBe('RPE 8');
    expect(effortText(9.5, 'rir')).toBe('RIR 0.5');
  });

  it('offers the right scales', () => {
    expect(effortChoices('rir').map((c) => c.label)).toEqual(['0', '1', '2', '3', '4', '5+']);
    expect(effortChoices('rpe').map((c) => c.rpe)).toEqual([6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]);
  });

  it('averages only rated sets', () => {
    expect(averageRpe([{ rpe: 8 }, { rpe: null }, { rpe: 9 }])).toBe(8.5);
    expect(averageRpe([{ rpe: null }])).toBeNull();
    expect(clampRpe(11)).toBe(10);
    expect(clampRpe(7.3)).toBe(7.5);
  });
});

describe('plates', () => {
  const kg = [25, 20, 15, 10, 5, 2.5, 1.25];
  it('loads a bar with the fewest plates', () => {
    expect(platesFor(100, 20, kg)).toEqual({ perSide: [25, 15], missingKg: 0, belowBar: false });
    expect(platesFor(62.5, 20, kg).perSide).toEqual([20, 1.25]);
    expect(platesFor(20, 20, kg).perSide).toEqual([]);
  });

  it('says what can’t be made', () => {
    const load = platesFor(61, 20, kg);
    expect(load.perSide).toEqual([20]);
    expect(load.missingKg).toBeCloseTo(1);
    expect(platesFor(15, 20, kg).belowBar).toBe(true);
  });

  it('works in pounds without float leftovers', () => {
    const s = defaultSettings('en-US');
    for (const lb of [135, 185, 225, 315, 405, 137.5 + 7.5]) {
      const load = platesFor(displayToKg(lb, 'imperial'), s.barKg, s.platesKg);
      expect(load.missingKg).toBe(0);
    }
    expect(platesFor(displayToKg(225, 'imperial'), s.barKg, s.platesKg).perSide).toHaveLength(2);
  });
});

describe('settings', () => {
  it('guesses units from the phone’s region', () => {
    expect(unitsForLocale('en-US')).toBe('imperial');
    expect(unitsForLocale('en-GB')).toBe('metric');
    expect(unitsForLocale('ja-JP')).toBe('metric');
    expect(unitsForLocale('en')).toBe('metric');
  });

  it('swaps bar and plates with the units', () => {
    const lb = withUnits(defaultSettings('en-GB'), 'imperial');
    expect(formatWeight(lb.barKg, 'imperial')).toBe('45');
    expect(lb.platesKg.map((p) => formatWeight(p, 'imperial'))).toEqual(['45', '35', '25', '10', '5', '2.5']);
  });
});

describe('trends', () => {
  it('averages the last seven days, not the last seven entries', () => {
    const points = [
      { day: '2026-01-01', value: 80 },
      { day: '2026-01-04', value: 82 },
      { day: '2026-01-20', value: 90 },
    ];
    expect(rollingAverage(points).map((p) => p.value)).toEqual([80, 81, 90]);
  });

  it('works out change per week, or says there isn’t enough', () => {
    const weekly = [0, 1, 2, 3].map((i) => ({ day: addDays('2026-01-01', i * 7), value: 80 + i * 0.5 }));
    expect(changePerWeek(weekly)).toBeCloseTo(0.5);
    expect(changePerWeek(weekly.slice(0, 2))).toBeNull();
    expect(
      changePerWeek([0, 1, 2].map((i) => ({ day: addDays('2026-01-01', i), value: 80 + i }))),
    ).toBeNull();
  });
});
