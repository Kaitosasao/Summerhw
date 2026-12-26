import { describe, expect, it } from 'vitest';
import { BENCH, entry, phase, plan, set, workout } from '../../tests/fixtures';
import { ALL } from '../../tests/fixtures';
import { makeGoal } from './goals';
import { monthReport, type ReportInput } from './report';

const exercises = new Map(ALL.map((e) => [e.id, e])) as unknown as ReportInput['exercises'];
const day = (d: string, kg: number, reps = 5) => workout(d, [entry(BENCH.id, [set(kg, reps), set(kg, reps)])]);
const base = (over: Partial<ReportInput> = {}): ReportInput => ({
  month: '2026-03', today: '2026-04-10', exercises, goals: [makeGoal('chest', 'hypertrophy', '2026-01-01')],
  measurements: [], plans: [], minRpe: 5, units: 'metric',
  workouts: [day('2026-02-10', 60), day('2026-02-20', 60), day('2026-03-03', 60), day('2026-03-10', 62.5), day('2026-03-17', 65)],
  ...over,
});

describe('monthReport', () => {
  it('compares with the two months before', () => {
    const r = monthReport(base());
    expect(r.partial).toBe(false);
    expect(r.totals).toMatchObject({ workouts: 3, sets: 6 });
    expect(r.before.workouts).toBe(2);
    expect(r.improved).toHaveLength(1);
    expect(r.improved[0]).toMatchObject({ exerciseId: BENCH.id, from: '70 kg', to: '75.8 kg', sessions: 3 });
    expect(r.held).toEqual([]);
  });

  it('calls three flat sessions held and says why', () => {
    const goals = [{ ...makeGoal('chest', 'hypertrophy', '2026-01-01'), bringUp: true }];
    const r = monthReport(base({ goals, workouts: [day('2026-02-10', 60), day('2026-03-03', 60), day('2026-03-10', 60), day('2026-03-17', 60)] }));
    expect(r.held).toHaveLength(1);
    expect(r.suggestions.length).toBeGreaterThan(0);
    for (const s of r.suggestions) expect(s.source).toMatch(/\d/);
    expect(r.suggestions[0]!.text).toContain('chest');
    expect(r.suggestions.some((s) => s.source.includes('70 kg'))).toBe(true);
  });

  it('counts sets per week over the days that passed', () => {
    const chest = (r: ReturnType<typeof monthReport>) => r.muscles.find((m) => m.muscle === 'chest')!;
    expect(chest(monthReport(base())).perWeek).toBeCloseTo((6 * 7) / 31);
    const half = monthReport(base({ today: '2026-03-14' }));
    expect(half.partial).toBe(true);
    expect(chest(half).perWeek).toBeCloseTo((4 * 7) / 14);
    // The first 14 days of February hold only one workout.
    expect(half.before.workouts).toBe(1);
  });

  it('gives no advice in the first two weeks of a month or without training', () => {
    expect(monthReport(base({ today: '2026-03-05' })).suggestions).toEqual([]);
    expect(monthReport(base({ month: '2026-04', today: '2026-04-30' })).suggestions).toEqual([]);
  });

  it('stays out of rehab', () => {
    const flat = [day('2026-02-10', 60), day('2026-03-03', 60), day('2026-03-10', 60), day('2026-03-17', 60)];
    const r = monthReport(base({ workouts: flat, goals: [makeGoal('chest', 'rehab', '2026-01-01')] }));
    expect(r.held).toEqual([]);
    expect(r.suggestions.filter((s) => s.text.toLowerCase().includes('chest') || s.text.includes(BENCH.name))).toEqual([]);
    const held = monthReport(base({ workouts: flat, plans: [plan({ muscles: ['chest'], phases: [phase({ selfProgress: false })] })] }));
    expect(held.held).toEqual([]);
  });
});
