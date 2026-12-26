import { describe, expect, it } from 'vitest';
import {
  BENCH,
  CURL,
  PLANK,
  PULLUP,
  SQUAT,
  LEG_EXT,
  entry,
  exercise,
  phase,
  plan,
  set,
  workout,
} from '../../tests/fixtures';
import { incrementFor, lighterWeight, plannedSets, suggestNext, type ProgressionInput } from './progression';
import { rulesForExercise } from './rehab';
import { sessionsFor } from './sessions';
import type { Exercise, SetTarget, WorkoutSet } from './types';
import { KG_PER_LB } from './units';

const target = (over: Partial<SetTarget> = {}): SetTarget => ({
  sets: 3,
  repMin: 8,
  repMax: 12,
  seconds: null,
  meters: null,
  weightKg: null,
  rpe: null,
  ...over,
});

/** History from oldest to newest, one list of sets per session, two days apart. */
function history(exerciseId: string, ...sessions: WorkoutSet[][]) {
  const workouts = sessions.map((sets, i) =>
    workout(`2026-01-${String(1 + i * 2).padStart(2, '0')}`, [entry(exerciseId, sets)]),
  );
  return sessionsFor(exerciseId, workouts);
}

const sets = (weight: number | null, reps: number[], rpe: number | null = null) =>
  reps.map((r) => set(weight, r, { rpe }));

function suggest(over: Partial<ProgressionInput> & { exercise?: Exercise }) {
  return suggestNext({
    exercise: BENCH,
    target: target(),
    method: 'repRange',
    history: [],
    today: '2026-01-10',
    units: 'metric',
    effortScale: 'rir',
    ...over,
  });
}

describe('increments', () => {
  it('depends on body part, equipment and units', () => {
    expect(incrementFor(BENCH, 'metric')).toBe(2.5);
    expect(incrementFor(SQUAT, 'metric')).toBe(5);
    expect(incrementFor(CURL, 'metric')).toBe(2);
    expect(incrementFor(SQUAT, 'imperial')).toBeCloseTo(10 * KG_PER_LB);
    expect(incrementFor(exercise({ incrementKg: 1.25 }), 'metric')).toBe(1.25);
  });

  it('backs off in whole steps, 5 to 10% where the plates allow it', () => {
    expect(lighterWeight(100, 2.5)).toBe(90);
    expect(lighterWeight(60, 2.5)).toBe(55);
    expect(lighterWeight(20, 2.5)).toBe(17.5);
    expect(lighterWeight(2, 2.5)).toBe(0);
  });
});

describe('rep range', () => {
  it('asks for a sensible start with no history', () => {
    const s = suggest({});
    expect(s.kind).toBe('first');
    expect(s.weightKg).toBeNull();
    expect(s.reason).toContain('14 times');
  });

  it('adds weight once every set reaches the top at RPE 9 or easier', () => {
    const s = suggest({ history: history('bench', sets(60, [12, 12, 12], 8)) });
    expect(s).toMatchObject({ kind: 'addWeight', weightKg: 62.5, reps: 8, basedOnDay: '2026-01-01' });
    expect(s.reason).toContain('3 × 12 at 60 kg');
    expect(s.reason).toContain('average RIR 2');
  });

  it('adds weight when effort wasn’t rated', () => {
    expect(suggest({ history: history('bench', sets(60, [12, 12, 12])) }).kind).toBe('addWeight');
  });

  it('repeats the weight if it was a grind', () => {
    const s = suggest({ history: history('bench', sets(60, [12, 12, 12], 9.5)) });
    expect(s).toMatchObject({ kind: 'repeat', weightKg: 60 });
  });

  it('asks for one more rep while still inside the range', () => {
    const s = suggest({ history: history('bench', sets(60, [11, 10, 9], 8)) });
    expect(s).toMatchObject({ kind: 'addReps', weightKg: 60, reps: 10 });
  });

  it('does not add weight if sets were skipped', () => {
    const s = suggest({ history: history('bench', sets(60, [12, 12], 8)) });
    expect(s).toMatchObject({ kind: 'repeat', weightKg: 60 });
    expect(s.reason).toContain('2 of 3 sets');
  });

  it('ignores warm-ups, drop sets and sets that broke a rehab limit', () => {
    const mixed = [
      set(20, 5, { kind: 'warmup' }),
      ...sets(60, [12, 12, 12], 8),
      set(40, 15, { kind: 'drop' }),
      set(80, 3, { limitWarnings: ['too heavy'] }),
    ];
    expect(suggest({ history: history('bench', mixed) })).toMatchObject({ kind: 'addWeight', weightKg: 62.5 });
  });

  it('uses the main weight when a lighter back-off set is mixed in', () => {
    const s = suggest({ history: history('bench', [...sets(60, [12, 12, 12], 8), set(50, 15)]) });
    expect(s).toMatchObject({ kind: 'addWeight', weightKg: 62.5 });
  });

  it('suggests a lighter week after three sessions without progress', () => {
    const s = suggest({
      history: history('bench', sets(60, [10, 9, 8]), sets(60, [10, 9, 8]), sets(60, [10, 8, 8])),
    });
    expect(s).toMatchObject({ kind: 'deload', weightKg: 55 });
    expect(s.reason).toContain('three sessions');
  });

  it('does not call it a stall when one session just had fewer sets', () => {
    const s = suggest({
      history: history('bench', sets(60, [10, 9, 8]), sets(60, [10, 9, 8]), sets(60, [11, 10])),
    });
    expect(s.kind).toBe('addReps');
  });

  it('suggests a lighter week when the same work keeps feeling harder', () => {
    const s = suggest({
      history: history('bench', sets(60, [10, 10, 9], 7), sets(60, [10, 10, 9], 8), sets(60, [10, 10, 9], 9)),
    });
    expect(s.kind).toBe('deload');
    expect(s.reason).toContain('harder');
  });

  it('starts lighter after weeks away', () => {
    const s = suggest({ history: history('bench', sets(60, [12, 12, 12], 8)), today: '2026-03-01' });
    expect(s).toMatchObject({ kind: 'reduce', weightKg: 55 });
    expect(s.reason).toContain('8 weeks');
  });
});

describe('linear', () => {
  const five = target({ sets: 3, repMin: 5, repMax: 5 });
  const linear = (h: ReturnType<typeof history>, rpe: number | null = null) =>
    suggest({ exercise: SQUAT, method: 'linear', target: { ...five, rpe }, history: h });

  it('adds a step when every rep was made', () => {
    expect(linear(history('squat', sets(100, [5, 5, 5], 9.5)))).toMatchObject({
      kind: 'addWeight',
      weightKg: 105,
      reps: 5,
    });
  });

  it('respects a target effort if one is set', () => {
    expect(linear(history('squat', sets(100, [5, 5, 5], 9)), 8).kind).toBe('repeat');
    expect(linear(history('squat', sets(100, [5, 5, 5], 8)), 8).kind).toBe('addWeight');
  });

  it('repeats after one miss and backs off after two in a row', () => {
    expect(linear(history('squat', sets(100, [5, 5, 4])))).toMatchObject({ kind: 'addReps', weightKg: 100, reps: 5 });
    const s = linear(history('squat', sets(100, [5, 5, 4]), sets(100, [5, 4, 4])));
    expect(s).toMatchObject({ kind: 'reduce', weightKg: 90 });
    expect(s.reason).toContain('two sessions in a row');
  });

  it('does not back off when sets were skipped but every rep was made', () => {
    const s = linear(history('squat', sets(100, [5, 5]), sets(100, [5, 5])));
    expect(s.kind).toBe('repeat');
  });
});

describe('bodyweight and time', () => {
  it('goes past the top of the range when there is no weight to add', () => {
    const s = suggest({ exercise: PULLUP, history: history('pullup', sets(null, [12, 12, 12])) });
    expect(s).toMatchObject({ kind: 'addReps', weightKg: null, reps: 13 });
    expect(plannedSets(s, target(), history('pullup', sets(null, [12, 12, 12]))[0] ?? null).map((p) => p.reps)).toEqual([
      13, 12, 12,
    ]);
  });

  it('takes assistance off an assisted pull-up', () => {
    const s = suggest({ exercise: PULLUP, history: history('pullup', sets(-20, [12, 12, 12])) });
    expect(s).toMatchObject({ kind: 'addWeight', weightKg: -17.5 });
  });

  it('adds seconds to holds', () => {
    const t = target({ repMin: null, repMax: null, seconds: 30 });
    const held = (...s: number[]) => history('plank', s.map((x) => set(null, null, { seconds: x })));
    expect(suggest({ exercise: PLANK, target: t, history: held(30, 32, 30) })).toMatchObject({ seconds: 35 });
    expect(suggest({ exercise: PLANK, target: t, history: held(30, 25, 20) })).toMatchObject({
      kind: 'repeat',
      seconds: 30,
    });
  });
});

describe('left and right apart', () => {
  it('works out each side on its own, so a weak leg never gets the strong leg’s weight', () => {
    const h = history('leg-ext', [
      ...[1, 2, 3].map(() => set(10, 12, { side: 'left' })),
      ...[1, 2, 3].map(() => set(30, 12, { side: 'right' })),
    ]);
    const left = suggest({ exercise: LEG_EXT, history: h, side: 'left' });
    const right = suggest({ exercise: LEG_EXT, history: h, side: 'right' });
    expect(left).toMatchObject({ kind: 'addWeight', weightKg: 15 });
    expect(right).toMatchObject({ kind: 'addWeight', weightKg: 35 });
  });
});

describe('rehab limits', () => {
  const at = (weight: number) => history('squat', sets(weight, [12, 12, 12], 7));
  const withPlan = (over: Parameters<typeof phase>[0], muscles: 'quads'[] = []) =>
    rulesForExercise(SQUAT, [plan({ muscles, phases: [phase(over)] })]);
  const limit = (type: 'maxLoad' | 'block' | 'maxReps', value: number | null) => ({
    id: 'l',
    type,
    exerciseId: null,
    muscle: 'quads' as const,
    value,
    note: '',
    createdAt: 0,
  });

  it('never goes over a weight limit, however well it went', () => {
    const s = suggest({ exercise: SQUAT, history: at(38), rules: withPlan({ limits: [limit('maxLoad', 40)] }) });
    expect(s).toMatchObject({ kind: 'capped', weightKg: 40 });
    expect(s.reason).toContain('40 kg');
  });

  it('comes down to the limit if earlier sessions were heavier', () => {
    const s = suggest({ exercise: SQUAT, history: at(80), rules: withPlan({ limits: [limit('maxLoad', 40)] }) });
    expect(s.weightKg).toBe(40);
  });

  it('keeps reps within a rep limit', () => {
    const s = suggest({
      exercise: SQUAT,
      history: history('squat', sets(30, [9, 9, 9])),
      rules: withPlan({ limits: [limit('maxReps', 8)], selfProgress: true }),
    });
    expect(s.reps).toBe(8);
  });

  it('suggests nothing for a blocked exercise', () => {
    const s = suggest({ exercise: SQUAT, history: at(80), rules: withPlan({ limits: [limit('block', null)] }) });
    expect(s).toMatchObject({ kind: 'blocked', weightKg: null, reps: null });
  });

  it('only repeats on covered muscles until the clinician allows more', () => {
    const hold = suggest({ exercise: SQUAT, history: at(40), rules: withPlan({}, ['quads']) });
    expect(hold).toMatchObject({ kind: 'repeat', weightKg: 40 });
    expect(hold.reason).toContain('clinician');
    const free = suggest({ exercise: SQUAT, history: at(40), rules: withPlan({ selfProgress: true }, ['quads']) });
    expect(free).toMatchObject({ kind: 'addWeight', weightKg: 45 });
  });

  it('follows a prescription to the letter', () => {
    const rules = withPlan({
      prescriptions: [
        {
          id: 'p',
          exerciseId: 'squat',
          sets: 2,
          repMin: 10,
          repMax: 12,
          seconds: null,
          loadKg: 20,
          restSec: null,
          perWeek: 3,
          note: '',
          source: 'clinician',
        },
      ],
    });
    const s = suggest({ exercise: SQUAT, history: at(80), rules });
    expect(s).toMatchObject({ kind: 'prescribed', weightKg: 20, reps: 12 });
  });
});

describe('planned sets', () => {
  it('gives the extra rep to one set only', () => {
    const h = history('bench', sets(60, [11, 10, 9]));
    const s = suggest({ history: h });
    expect(plannedSets(s, target(), h[0] ?? null).map((p) => p.reps)).toEqual([12, 10, 9]);
  });

  it('gives it to the first set that still has room', () => {
    const h = history('bench', sets(60, [12, 10, 9]));
    expect(plannedSets(suggest({ history: h }), target(), h[0] ?? null).map((p) => p.reps)).toEqual([12, 11, 9]);
  });

  it('fills every set after a jump in weight', () => {
    const h = history('bench', sets(60, [12, 12, 12]));
    const planned = plannedSets(suggest({ history: h }), target(), h[0] ?? null);
    expect(planned).toHaveLength(3);
    expect(new Set(planned.map((p) => p.weightKg))).toEqual(new Set([62.5]));
  });
});
