import { describe, expect, it } from 'vitest';
import { entry, set, workout } from '../../tests/fixtures';
import { personalBests, recordsBroken, recordsInSession } from './records';
import { sessionsFor, sessionsForSide, volumeLoad, fullSets, mainWeight } from './sessions';
import { bestOneRepMax, estimateOneRepMax, expectedReps, oneRepMaxSeries, topSet } from './strength';

describe('estimated max', () => {
  it('uses Epley, and a single is its own max', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(116.67, 1);
    expect(estimateOneRepMax(60, 10)).toBe(80);
  });

  it('gives nothing where the estimate would be a guess', () => {
    expect(estimateOneRepMax(60, 11)).toBeNull();
    expect(estimateOneRepMax(60, 0)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(-20, 5)).toBeNull();
    expect(estimateOneRepMax(null, 5)).toBeNull();
  });

  it('turns back into reps', () => {
    expect(expectedReps(80, 60)).toBe(10);
    expect(expectedReps(80, 80)).toBe(1);
    expect(expectedReps(80, 100)).toBe(1);
  });

  it('finds the best and the heaviest set', () => {
    const sets = [set(100, 5), set(105, 2), set(120, 5, { kind: 'warmup' }), set(200, 1, { completedAt: null })];
    expect(bestOneRepMax(sets)?.set.weightKg).toBe(100);
    expect(topSet(sets)?.weightKg).toBe(105);
  });
});

describe('records', () => {
  const past = [set(60, 10), set(60, 8), set(50, 12)];

  it('has no records the first time', () => {
    expect(recordsBroken(set(60, 10), [], 'weightReps')).toEqual([]);
    expect(recordsBroken(set(60, 10), [set(20, 10, { kind: 'warmup' })], 'weightReps')).toEqual([]);
  });

  it('spots a heavier weight and a better estimated max', () => {
    expect(recordsBroken(set(62.5, 10), past, 'weightReps')).toEqual(['weight', 'oneRepMax']);
    expect(recordsBroken(set(62.5, 3), past, 'weightReps')).toEqual(['weight']);
  });

  it('spots more reps at a weight used before', () => {
    expect(recordsBroken(set(50, 13), past, 'weightReps')).toEqual(['reps']);
    expect(recordsBroken(set(60, 11), past, 'weightReps')).toEqual(['reps']);
    expect(recordsBroken(set(55, 9), past, 'weightReps')).toEqual([]);
  });

  it('does not count matching an old best', () => {
    expect(recordsBroken(set(60, 10), past, 'weightReps')).toEqual([]);
  });

  it('never counts warm-ups or sets over a rehab limit', () => {
    expect(recordsBroken(set(100, 10, { kind: 'warmup' }), past, 'weightReps')).toEqual([]);
    expect(recordsBroken(set(100, 10, { limitWarnings: ['over'] }), past, 'weightReps')).toEqual([]);
  });

  it('compares each side with itself', () => {
    const sided = [set(10, 10, { side: 'left' }), set(30, 10, { side: 'right' })];
    expect(recordsBroken(set(12, 10, { side: 'left' }), sided, 'weightReps')).toContain('weight');
    expect(recordsBroken(set(12, 10, { side: 'right' }), sided, 'weightReps')).toEqual([]);
  });

  it('handles bodyweight, holds and distance', () => {
    expect(recordsBroken(set(null, 13), [set(null, 12)], 'reps')).toEqual(['reps']);
    expect(recordsBroken(set(5, 5), [set(null, 12)], 'reps')).toEqual(['weight']);
    const hold = (s: number) => set(null, null, { seconds: s });
    expect(recordsBroken(hold(61), [hold(60)], 'time')).toEqual(['time']);
    expect(recordsBroken(hold(60), [hold(60)], 'time')).toEqual([]);
    const run = (m: number) => set(null, null, { meters: m, seconds: 600 });
    expect(recordsBroken(run(2100), [run(2000)], 'cardio')).toEqual(['distance']);
  });

  it('counts each record once within a session', () => {
    const now = [
      set(62.5, 8, { id: 'a', completedAt: 1 }),
      set(62.5, 8, { id: 'b', completedAt: 2 }),
      set(65, 5, { id: 'c', completedAt: 3 }),
    ];
    const history = sessionsFor('bench', [workout('2026-01-01', [entry('bench', past)])]);
    const found = recordsInSession(now, history, 'weightReps');
    expect(found.get('a')).toContain('weight');
    expect(found.has('b')).toBe(false);
    expect(found.get('c')).toContain('weight');
  });

  it('lists all-time bests with the day they were set', () => {
    const history = sessionsFor('bench', [
      workout('2026-01-01', [entry('bench', [set(60, 10), set(70, 5)])]),
      workout('2026-01-08', [entry('bench', [set(70, 5), set(60, 12)])]),
    ]);
    const bests = personalBests(history);
    expect(bests.weight).toMatchObject({ value: 70, day: '2026-01-01' });
    expect(bests.reps).toMatchObject({ value: 12, day: '2026-01-08' });
    expect(bests.oneRepMax?.value).toBeCloseTo(81.67, 1);
    expect(bests.byReps.map((r) => [r.reps, r.best.value])).toEqual([
      [5, 70],
      [10, 60],
      [12, 60],
    ]);
  });
});

describe('sessions', () => {
  it('joins two entries of one exercise and skips unfinished work', () => {
    const w = [
      workout('2026-01-01', [entry('bench', [set(60, 10)]), entry('squat', [set(90, 5)]), entry('bench', [set(50, 12)])]),
      workout('2026-01-03', [entry('bench', [set(60, 10, { completedAt: null })])]),
      workout('2026-01-05', [entry('bench', [set(65, 10)])], { status: 'active' }),
    ];
    const s = sessionsFor('bench', w);
    expect(s).toHaveLength(1);
    expect(s[0]?.sets).toHaveLength(2);
  });

  it('is newest first and can leave one workout out', () => {
    const w = [workout('2026-01-01', [entry('bench', [set(60, 10)])]), workout('2026-01-03', [entry('bench', [set(65, 10)])])];
    expect(sessionsFor('bench', w).map((s) => s.day)).toEqual(['2026-01-03', '2026-01-01']);
    expect(sessionsFor('bench', w, { excludeWorkoutId: w[1]?.id })).toHaveLength(1);
    expect(oneRepMaxSeries(sessionsFor('bench', w)).map((p) => p.day)).toEqual(['2026-01-01', '2026-01-03']);
  });

  it('adds up volume without warm-ups or assistance', () => {
    expect(volumeLoad([set(20, 10, { kind: 'warmup' }), set(60, 10), set(-20, 8), set(null, 12)])).toBe(600);
  });

  it('counts a left and right pair as one set', () => {
    const left = set(10, 10, { side: 'left' });
    const right = set(10, 10, { side: 'right' });
    expect(fullSets([left, right, left, right])).toBe(2);
    expect(fullSets([left, right, left])).toBe(1);
    expect(fullSets([left, left])).toBe(2);
    expect(fullSets([set(10, 10), left, right])).toBe(2);
  });

  it('finds the main weight, heavier on a tie', () => {
    expect(mainWeight([set(60, 8), set(60, 8), set(70, 3)])).toBe(60);
    expect(mainWeight([set(60, 8), set(70, 3)])).toBe(70);
    expect(mainWeight([set(null, 8)])).toBeNull();
  });

  it('splits sessions by side', () => {
    const s = sessionsFor('x', [workout('2026-01-01', [entry('x', [set(10, 10, { side: 'left' }), set(20, 10)])])]);
    expect(sessionsForSide(s, 'left')[0]?.sets).toHaveLength(2);
    expect(sessionsForSide(s, 'right')[0]?.sets).toHaveLength(1);
  });
});
