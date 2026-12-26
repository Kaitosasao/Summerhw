import { describe, expect, it } from 'vitest';
import { ALL, BENCH, SQUAT, context, entry, phase, plan, routine, set, workout } from '../../tests/fixtures';
import { exercisesFor, flatMeasurements, listMuscles, musclesToWorkOn } from './attention';
import { addDays } from './dates';
import { currentGoals, goalOn, makeGoal, newRoutineItem, regionGoalType, replaceGoal, restSecondsFor, weeklyTarget } from './goals';
import { attachHeart, summariseHeart } from './heart';
import { readinessOn } from './readiness';
import { nextRoutine, plannedDaysPerWeek, weekStreak, workoutsPerWeek } from './stats';
import type { HealthDay, Measurement, MeasurementKind } from './types';
import { setCredit, volumeByMuscle, volumeStatus, weeklyVolumes } from './volume';

const map = new Map(ALL.map((e) => [e.id, e]));
const today = '2026-02-01';

describe('weekly volume', () => {
  it('counts direct work 1 and helping muscles 0.5', () => {
    const v = volumeByMuscle([workout(today, [entry('bench', [set(60, 10), set(60, 10)])])], map, 6);
    expect(v.chest).toEqual({ total: 2, direct: 2 });
    expect(v.triceps).toEqual({ total: 1, direct: 0 });
    expect(v.quads.total).toBe(0);
  });

  it('skips warm-ups, undone sets and sets that were too easy, but not unrated ones', () => {
    expect(setCredit(set(60, 10, { kind: 'warmup' }), 6)).toBe(0);
    expect(setCredit(set(60, 10, { completedAt: null }), 6)).toBe(0);
    expect(setCredit(set(60, 10, { rpe: 5.5 }), 6)).toBe(0);
    expect(setCredit(set(60, 10, { rpe: 6 }), 6)).toBe(1);
    expect(setCredit(set(60, 10), 6)).toBe(1);
    expect(setCredit(set(60, 10, { side: 'left' }), 6)).toBe(0.5);
  });

  it('ignores exercises that no longer exist', () => {
    expect(volumeByMuscle([workout(today, [entry('gone', [set(60, 10)])])], map, 6).chest.total).toBe(0);
  });

  it('includes empty weeks', () => {
    const w = [workout('2026-01-06', [entry('bench', [set(60, 10)])]), workout('2026-01-20', [entry('bench', [set(60, 10)])])];
    const weeks = weeklyVolumes(w, map, 6, '2026-01-05', '2026-01-19');
    expect(weeks.map((x) => x.volume.chest.total)).toEqual([1, 0, 1]);
  });

  it('compares with a goal', () => {
    const goal = { min: 10, max: 20 };
    expect(volumeStatus(9, goal)).toBe('under');
    expect(volumeStatus(10, goal)).toBe('in');
    expect(volumeStatus(20, goal)).toBe('in');
    expect(volumeStatus(21, goal)).toBe('over');
    expect(volumeStatus(5, null)).toBe('none');
  });
});

describe('goals', () => {
  it('gives every muscle a goal, and small muscles no minimum', () => {
    const goals = currentGoals([makeGoal('chest', 'hypertrophy', '2026-01-01')]);
    expect(goals.chest.type).toBe('hypertrophy');
    expect(goals.quads.type).toBe('general');
    expect(goals.neck.setsMin).toBe(0);
    expect(regionGoalType(goals, 'lower')).toBe('general');
    expect(regionGoalType(goals, 'upper')).toBe('mixed');
  });

  it('keeps the history when a goal changes', () => {
    const old = makeGoal('quads', 'hypertrophy', '2026-01-01');
    const { put, remove } = replaceGoal([old], makeGoal('quads', 'strength', today), today);
    expect(remove).toEqual([]);
    const stored = put;
    expect(goalOn(stored, 'quads', '2026-01-15')?.type).toBe('hypertrophy');
    expect(goalOn(stored, 'quads', today)?.type).toBe('strength');
    expect(currentGoals(stored).quads.type).toBe('strength');
  });

  it('replaces a goal set earlier the same day instead of keeping both', () => {
    const first = makeGoal('quads', 'hypertrophy', today);
    expect(replaceGoal([first], makeGoal('quads', 'strength', today), today)).toMatchObject({ remove: [first.id], put: [{ type: 'strength' }] });
  });

  it('asks for more sets when bringing a muscle up, but not above the ceiling', () => {
    const g = makeGoal('chest', 'hypertrophy', today);
    expect(weeklyTarget(g)).toEqual({ min: 10, max: 20 });
    expect(weeklyTarget({ ...g, bringUp: true })).toEqual({ min: 14, max: 20 });
    expect(weeklyTarget({ ...makeGoal('neck', 'hypertrophy', today), bringUp: true })?.min).toBe(14);
    expect(weeklyTarget(makeGoal('quads', 'rehab', today))).toBeNull();
  });

  it('sets rest from the exercise, then the goal', () => {
    const { goals } = context({ goalType: 'strength', muscles: ['quads'] });
    expect(restSecondsFor(SQUAT, goals)).toBe(180);
    expect(restSecondsFor(SQUAT, goals, 60)).toBe(60);
    expect(restSecondsFor({ ...SQUAT, restSec: 240 }, goals)).toBe(240);
    expect(newRoutineItem(SQUAT, goals)).toMatchObject({ sets: 3, repMin: 5, repMax: 5 });
    expect(newRoutineItem(BENCH, goals)).toMatchObject({ repMin: 8, repMax: 12 });
  });
});

describe('what to work on', () => {
  const m = (kind: MeasurementKind, day: string, value: number): Measurement => ({ id: `${kind}${day}`, kind, customName: null, day, value, note: '', source: 'manual', updatedAt: 0 });
  const base = {
    exercises: map,
    measurements: [] as Measurement[],
    minRpe: 6,
    today,
    workouts: [workout(addDays(today, -2), [entry('bench', Array.from({ length: 10 }, () => set(60, 10)))])],
  };

  it('ranks muscles by how far they are behind', () => {
    const goals = context({ goalType: 'hypertrophy', muscles: ['chest', 'triceps', 'lats'] }).goals;
    const list = musclesToWorkOn({ ...base, goals });
    expect(list.map((a) => a.muscle)).not.toContain('chest');
    const at = (x: string) => list.findIndex((a) => a.muscle === x);
    expect(at('lats')).toBeLessThan(at('triceps'));
    expect(list[at('triceps')]?.reasons[0]).toBe('5 of 10 sets in the last 7 days.');
  });

  it('puts muscles the user wants to bring up first and says so', () => {
    const goals = context({ goalType: 'hypertrophy', muscles: ['chest', 'biceps', 'calves'] }).goals;
    goals.calves = { ...goals.calves, bringUp: true };
    const [first] = musclesToWorkOn({ ...base, goals });
    expect(first?.muscle).toBe('calves');
    expect(first?.reasons[0]).toContain('bring up');
  });

  it('leaves rehab muscles to the clinician', () => {
    const goals = context({ goalType: 'rehab', muscles: ['quads', 'hamstrings'] }).goals;
    const list = musclesToWorkOn({ ...base, goals }).map((a) => a.muscle);
    expect(list).not.toContain('quads');
    expect(list).not.toContain('hamstrings');
  });

  it('notices a flat tape measurement, but only past measuring error and enough weeks', () => {
    const flat = [m('armLeft', addDays(today, -80), 36), m('armLeft', addDays(today, -1), 36.3)];
    expect(flatMeasurements(flat, today)).toMatchObject([{ kind: 'armLeft' }]);
    expect(flatMeasurements([flat[0]!, m('armLeft', addDays(today, -1), 37)], today)).toEqual([]);
    expect(flatMeasurements([m('armLeft', addDays(today, -30), 36), flat[1]!], today)).toEqual([]);
    expect(flatMeasurements([m('armLeft', addDays(today, -160), 36), m('armLeft', addDays(today, -60), 36)], today)).toEqual([]);
  });

  it('never suggests an exercise the rehab plan limits', () => {
    const p = plan({ phases: [phase({ limits: [{ id: 'l', type: 'block', exerciseId: 'squat', muscle: null, value: null, note: '', createdAt: 0 }] })] });
    expect(exercisesFor('quads', map, [], []).map((e) => e.id)).toContain('squat');
    expect(exercisesFor('quads', map, [], [p]).map((e) => e.id)).not.toContain('squat');
    expect(exercisesFor('quads', map, [], [plan({ muscles: ['quads'] })])).toEqual([]);
  });

  it('offers exercises the user already does first', () => {
    const used = [workout('2026-01-20', [entry('leg-ext', [set(20, 12)])])];
    expect(exercisesFor('quads', map, used, []).map((e) => e.id)[0]).toBe('leg-ext');
    expect(listMuscles(['chest', 'lats', 'quads'])).toBe('Chest, lats and quads');
  });
});

describe('readiness', () => {
  const days = (over: Partial<HealthDay> = {}, count = 28): HealthDay[] => [
    ...Array.from({ length: count }, (_, i) => ({
      day: addDays(today, -1 - i),
      restingHr: 55 + (i % 3) - 1,
      hrvMs: 60 + (i % 5) * 2 - 4,
      sleepMin: 450 + (i % 3) * 15 - 15,
      source: 'google' as const,
      updatedAt: 0,
    })),
    { day: today, restingHr: 55, hrvMs: 60, sleepMin: 450, source: 'google', updatedAt: 0, ...over },
  ];

  it('is normal on a normal day', () => {
    expect(readinessOn(days(), today)).toMatchObject({ level: 'normal', reason: 'Close to your 28-day average.' });
  });

  it('does not worry about one reading that is slightly off', () => {
    const r = readinessOn(days({ restingHr: 57 }), today);
    expect(r.metrics.find((x) => x.metric === 'restingHr')?.level).toBe('somewhatLow');
    expect(r.level).toBe('normal');
    expect(r.reason).toContain('Resting heart rate 57 bpm, usually 55 bpm');
  });

  it('drops when readings agree or one is far off', () => {
    expect(readinessOn(days({ restingHr: 57, sleepMin: 415 }), today).level).toBe('somewhatLow');
    expect(readinessOn(days({ restingHr: 70 }), today).level).toBe('somewhatLow');
    expect(readinessOn(days({ restingHr: 70, hrvMs: 30 }), today).level).toBe('low');
  });

  it('only counts the unhelpful direction', () => {
    expect(readinessOn(days({ restingHr: 40, hrvMs: 120, sleepMin: 600 }), today).level).toBe('normal');
  });

  it('waits for enough days', () => {
    expect(readinessOn(days({}, 5), today).level).toBe('unknown');
    expect(readinessOn([], today).reason).toBe('No reading for this day yet.');
  });
});

describe('heart rate', () => {
  it('finds the peak and the reading a minute later', () => {
    const w = workout(today, [entry('bench', [set(60, 10, { completedAt: 200_000 }), set(60, 10, { completedAt: 400_000 })])]);
    const samples = [
      { at: 150_000, bpm: 120 },
      { at: 205_000, bpm: 140 },
      { at: 262_000, bpm: 105 },
      { at: 395_000, bpm: 150 },
    ];
    const [a, b] = attachHeart(w, samples).entries[0]!.sets;
    expect(a?.heart).toEqual({ peak: 140, after60: 105 });
    expect(b?.heart).toEqual({ peak: 150, after60: null });
  });

  it('thins long recordings but keeps the true maximum', () => {
    const samples = Array.from({ length: 5000 }, (_, i) => ({ at: i * 1000, bpm: i === 777 ? 190 : 110 }));
    const h = summariseHeart({ id: 'w', startedAt: 0 }, samples, 1);
    expect(h?.points.length).toBeLessThanOrEqual(600);
    expect(h?.max).toBe(190);
    expect(summariseHeart({ id: 'w', startedAt: 0 }, [], 1)).toBeNull();
  });
});

describe('weeks and routines', () => {
  it('counts a streak and forgives a week that just started', () => {
    expect(weekStreak(['2026-01-20', '2026-01-13', '2026-01-06'], 1, '2026-01-27')).toBe(3);
    expect(weekStreak(['2026-01-20', '2026-01-06'], 1, '2026-01-21')).toBe(1);
    expect(weekStreak([], 1, today)).toBe(0);
    expect(workoutsPerWeek([workout('2026-01-20', [])], 1, 2, '2026-01-27').map((w) => w.count)).toEqual([1, 0]);
  });

  it('offers today’s routine, then the next one in line', () => {
    const push = routine({ name: 'Push', order: 0, weekdays: [1] });
    const pull = routine({ name: 'Pull', order: 1, weekdays: [3] });
    const list = [pull, push];
    expect(nextRoutine(list, [], '2026-02-02', 1)).toMatchObject({ routine: { name: 'Push' }, plannedToday: true });
    const did = workout('2026-02-02', [], { routineId: push.id });
    expect(nextRoutine(list, [did], '2026-02-02', 1)).toMatchObject({ routine: { name: 'Pull' }, plannedToday: false });
    expect(nextRoutine(list, [], '2026-02-05', 4)).toMatchObject({ routine: { name: 'Push' }, plannedToday: false });
    expect(nextRoutine([], [], today, 0)).toBeNull();
    expect(plannedDaysPerWeek([push, pull, routine({ weekdays: [1, 5] })])).toBe(3);
  });
});
