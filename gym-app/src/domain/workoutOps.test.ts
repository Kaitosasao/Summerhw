import { describe, expect, it } from 'vitest';
import {
  BENCH,
  CURL,
  LEG_EXT,
  PULLUP,
  SQUAT,
  context,
  entry,
  item,
  phase,
  plan,
  routine,
  set,
  workout,
} from '../../tests/fixtures';
import { fieldsFor, ghostValues, missingField, resolveValues } from './prefill';
import { NO_RULES, rulesForExercise } from './rehab';
import { sessionsFor } from './sessions';
import type { Exercise, Workout } from './types';
import {
  addEntries,
  addSet,
  addWarmups,
  adjustRest,
  buildEntry,
  completeSet,
  differsFromRoutine,
  dismissSuggestion,
  editSet,
  finishWorkout,
  itemsFromWorkout,
  moveEntry,
  newSet,
  removeEntry,
  removeSet,
  reopenSet,
  replaceEntry,
  setNumber,
  setSplitSides,
  startWorkout,
  warmupPlan,
} from './workoutOps';

const NOW = 1_770_000_000_000;
const tick = (w: Workout, e = 0, s = 0, values = { weightKg: 60, reps: 10, seconds: null, meters: null }, restSec = 90) => {
  const en = w.entries[e]!;
  return completeSet(w, en.id, en.sets[s]!.id, values, { now: NOW, units: 'metric', rules: NO_RULES, restSec });
};
const active = (...entries: Workout['entries']) => workout('2026-02-01', entries, { status: 'active', endedAt: null });

describe('starting a workout', () => {
  it('lays out a routine with targets, numbers and advice', () => {
    const history = [workout('2026-01-28', [entry('bench', [set(60, 12), set(60, 12), set(60, 12)])])];
    const w = startWorkout({ name: 'Push', routine: routine(), now: NOW }, context({ history }));
    expect(w.status).toBe('active');
    expect(w.exerciseIds).toEqual(['bench']);
    expect(w.entries[0]?.sets).toHaveLength(3);
    expect(w.entries[0]?.suggestions[0]).toMatchObject({ kind: 'addWeight', weightKg: 62.5, status: 'open' });
    expect(w.entries[0]?.sets[0]?.planned).toMatchObject({ weightKg: 62.5, reps: 8 });
  });

  it('skips exercises that no longer exist instead of failing', () => {
    const r = routine({ items: [item({ exerciseId: 'gone' }), item()] });
    expect(startWorkout({ name: 'x', routine: r, now: NOW }, context()).entries).toHaveLength(1);
  });

  it('repeats last time’s number of sets for an exercise added on the spot', () => {
    const history = [workout('2026-01-28', [entry('bench', [1, 2, 3, 4, 5].map(() => set(60, 8)))])];
    expect(buildEntry(BENCH, null, context({ history })).sets).toHaveLength(5);
    expect(buildEntry(BENCH, null, context()).sets).toHaveLength(3);
  });

  it('uses the goal of the main muscle for the method', () => {
    const history = [workout('2026-01-28', [entry('squat', [set(100, 5), set(100, 5), set(100, 5)])])];
    const strong = buildEntry(SQUAT, item({ exerciseId: 'squat', repMin: 5, repMax: 5 }), context({ history, goalType: 'strength', muscles: ['quads'] }));
    expect(strong.suggestions[0]).toMatchObject({ kind: 'addWeight', weightKg: 105, reps: 5 });
    const rehab = buildEntry(SQUAT, item({ exerciseId: 'squat', repMin: 5, repMax: 5 }), context({ history, goalType: 'rehab', muscles: ['quads'] }));
    expect(rehab.suggestions[0]).toMatchObject({ kind: 'repeat', weightKg: 100 });
  });

  it('keeps left and right separate, each with its own numbers', () => {
    const split: Exercise = { ...LEG_EXT, splitSides: true };
    const history = [
      workout('2026-01-28', [
        entry('leg-ext', [set(10, 12, { side: 'left' }), set(30, 12, { side: 'right' }), set(10, 12, { side: 'left' }), set(30, 12, { side: 'right' })]),
      ]),
    ];
    const e = buildEntry(split, item({ exerciseId: 'leg-ext', sets: 2 }), context({ history }));
    expect(e.sets.map((s) => s.side)).toEqual(['left', 'right', 'left', 'right']);
    expect(e.sets.map((s) => s.planned?.weightKg)).toEqual([15, 35, 15, 35]);
    expect(e.suggestions.map((s) => s.side)).toEqual(['left', 'right']);
  });

  it('follows the rehab prescription instead of the routine', () => {
    const p = plan({
      phases: [
        phase({
          prescriptions: [
            { id: 'p', exerciseId: 'squat', sets: 2, repMin: 15, repMax: 15, seconds: null, loadKg: 10, restSec: 45, perWeek: null, note: '', source: 'clinician' },
          ],
        }),
      ],
    });
    const e = buildEntry(SQUAT, item({ exerciseId: 'squat', sets: 5 }), context({ plans: [p] }));
    expect(e.sets).toHaveLength(2);
    expect(e.sets[0]?.planned).toMatchObject({ weightKg: 10, reps: 15 });
    expect(e.restSec).toBe(45);
  });
});

describe('ticking sets', () => {
  it('stores the numbers and starts the timer', () => {
    const w = tick(active(entry('bench', [newSet(), newSet()])));
    expect(w.entries[0]?.sets[0]).toMatchObject({ weightKg: 60, reps: 10, completedAt: NOW, limitWarnings: [] });
    expect(w.rest).toEqual({ entryId: w.entries[0]?.id, startedAt: NOW, endsAt: NOW + 90_000 });
  });

  it('does not start a timer after a warm-up, before a drop set, or between sides', () => {
    expect(tick(active(entry('bench', [newSet('warmup'), newSet()]))).rest).toBeNull();
    expect(tick(active(entry('bench', [newSet(), newSet('drop')]))).rest).toBeNull();
    const sided = active(entry('leg-ext', [newSet('working', 'left'), newSet('working', 'right')], { splitSides: true }));
    expect(tick(sided).rest).toBeNull();
    expect(tick(tick(sided), 0, 1).rest).not.toBeNull();
  });

  it('can be undone, which also stops the timer it started', () => {
    const w = tick(active(entry('bench', [newSet()])));
    const e = w.entries[0]!;
    const back = reopenSet(w, e.id, e.sets[0]!.id);
    expect(back.entries[0]?.sets[0]).toMatchObject({ completedAt: null, weightKg: 60, reps: 10 });
    expect(back.rest).toBeNull();
  });

  it('flags a set over a rehab limit, and clears it when corrected', () => {
    const rules = { ...NO_RULES, maxLoadKg: 50 };
    const w0 = active(entry('squat', [newSet()]));
    const e = w0.entries[0]!;
    const s = e.sets[0]!;
    const w = completeSet(w0, e.id, s.id, { weightKg: 60, reps: 10, seconds: null, meters: null }, { now: NOW, units: 'metric', rules, restSec: 0 });
    expect(w.entries[0]?.sets[0]?.limitWarnings).toHaveLength(1);
    const fixed = editSet(w, e.id, s.id, { weightKg: 50 }, { rules, units: 'metric' });
    expect(fixed.entries[0]?.sets[0]?.limitWarnings).toEqual([]);
  });

  it('counts sets across entries of the same exercise for a set limit', () => {
    const w = active(entry('squat', [newSet('warmup'), newSet(), newSet()]), entry('bench', [newSet()]), entry('squat', [newSet()]));
    const last = w.entries[2]!;
    expect(setNumber(w, last.id, last.sets[0]!.id)).toBe(3);
    expect(setNumber(w, w.entries[0]!.id, w.entries[0]!.sets[1]!.id)).toBe(1);
  });

  it('moves the timer and ends it at zero', () => {
    const w = tick(active(entry('bench', [newSet(), newSet()])));
    expect(adjustRest(w, 15, NOW).rest?.endsAt).toBe(NOW + 105_000);
    expect(adjustRest(w, -15, NOW + 80_000).rest).toBeNull();
  });
});

describe('greyed-out numbers', () => {
  const previous = sessionsFor('bench', [workout('2026-01-28', [entry('bench', [set(20, 8, { kind: 'warmup' }), set(60, 12), set(60, 10)])])])[0]!;

  it('uses last time’s set in the same position', () => {
    const e = entry('bench', [newSet('warmup'), newSet(), newSet()]);
    expect(ghostValues(e, 0, previous)).toMatchObject({ weightKg: 20, reps: 8 });
    expect(ghostValues(e, 1, previous)).toMatchObject({ weightKg: 60, reps: 12 });
    expect(ghostValues(e, 2, previous)).toMatchObject({ weightKg: 60, reps: 10 });
  });

  it('prefers the plan', () => {
    const plan = { weightKg: 62.5, reps: 8, seconds: null, meters: null, rpe: null };
    expect(ghostValues(entry('bench', [newSet('working', null, plan)]), 0, previous)).toMatchObject({ weightKg: 62.5, reps: 8 });
  });

  it('follows the weight actually used once you stray from the plan', () => {
    const plan = { weightKg: 62.5, reps: 8, seconds: null, meters: null, rpe: null };
    const e = entry('bench', [set(65, 8, { planned: plan }), newSet('working', null, plan)]);
    expect(ghostValues(e, 1, previous)).toMatchObject({ weightKg: 65, reps: 8 });
    const onPlan = entry('bench', [set(62.5, 8, { planned: plan }), newSet('working', null, { ...plan, weightKg: 70 })]);
    expect(ghostValues(onPlan, 1, previous).weightKg).toBe(70);
  });

  it('does not carry one side’s weight over the other side’s plan', () => {
    const p = (weightKg: number) => ({ weightKg, reps: 12, seconds: null, meters: null, rpe: null });
    const e = entry('leg-ext', [set(30, 12, { side: 'right', planned: p(25) }), newSet('working', 'left', p(10))]);
    expect(ghostValues(e, 1, null).weightKg).toBe(10);
  });

  it('copies the set above when there is nothing else', () => {
    expect(ghostValues(entry('bench', [set(40, 9), newSet()]), 1, null)).toMatchObject({ weightKg: 40, reps: 9 });
    expect(ghostValues(entry('bench', [newSet()]), 0, null)).toMatchObject({ weightKg: null, reps: null });
  });

  it('knows what is still missing', () => {
    const v = { weightKg: null, reps: null, seconds: null, meters: null };
    expect(missingField('weightReps', v)).toBe('weightKg');
    expect(missingField('weightReps', { ...v, weightKg: 0 })).toBe('reps');
    expect(missingField('weightReps', { ...v, weightKg: 60, reps: 0 })).toBe('reps');
    expect(missingField('reps', { ...v, reps: 8 })).toBeNull();
    expect(missingField('time', v)).toBe('seconds');
    expect(missingField('cardio', { ...v, meters: 1000 })).toBeNull();
    expect(resolveValues(set(null, 9), { ...v, weightKg: 50, reps: 12 })).toMatchObject({ weightKg: 50, reps: 9 });
    expect(fieldsFor('cardio')).toEqual(['meters', 'seconds']);
  });
});

describe('changing the plan mid-workout', () => {
  it('adds sets of the same kind, in pairs when split', () => {
    expect(addSet(entry('bench', [set(60, 10)])).sets).toHaveLength(2);
    expect(addSet(entry('bench', [newSet('warmup')])).sets[1]?.kind).toBe('working');
    const pair = addSet(entry('leg-ext', [newSet('working', 'left'), newSet('working', 'right')], { splitSides: true }));
    expect(pair.sets.map((s) => s.side)).toEqual(['left', 'right', 'left', 'right']);
    const withWarmup = addSet(entry('bench', [newSet('warmup'), newSet()]), 'warmup');
    expect(withWarmup.sets.map((s) => s.kind)).toEqual(['warmup', 'warmup', 'working']);
  });

  it('splits and rejoins only the sets still to do', () => {
    const e = entry('leg-ext', [set(20, 10), newSet(), newSet()]);
    const split = setSplitSides(e, true);
    expect(split.sets.map((s) => s.side)).toEqual([null, 'left', 'right', 'left', 'right']);
    expect(new Set(split.sets.map((s) => s.id)).size).toBe(5);
    expect(setSplitSides(split, false).sets.map((s) => s.side)).toEqual([null, null, null]);
  });

  it('moves, removes and replaces exercises without losing done sets', () => {
    let w = active(entry('bench', [set(60, 10), newSet()]), entry('curl', [newSet()]));
    const [bench, curl] = [w.entries[0]!, w.entries[1]!];
    expect(moveEntry(w, bench.id, 1).entries.map((e) => e.exerciseId)).toEqual(['curl', 'bench']);
    expect(moveEntry(w, bench.id, -1)).toBe(w);
    expect(removeEntry(w, curl.id).exerciseIds).toEqual(['bench']);
    w = replaceEntry(w, bench.id, buildEntry(CURL, null, context()));
    expect(w.entries.map((e) => [e.exerciseId, e.sets.length])).toEqual([['bench', 1], ['curl', 3], ['curl', 1]]);
    expect(addEntries(w, [buildEntry(PULLUP, null, context())]).exerciseIds).toContain('pullup');
    expect(removeSet(bench, bench.sets[0]!.id).sets).toHaveLength(1);
  });

  it('dismissing a suggestion goes back to last time’s numbers', () => {
    const history = [workout('2026-01-28', [entry('bench', [set(60, 12), set(60, 12), set(60, 12)])])];
    const e = dismissSuggestion(buildEntry(BENCH, item(), context({ history })), null, history);
    expect(e.suggestions[0]?.status).toBe('dismissed');
    expect(e.sets.map((s) => [s.planned?.weightKg, s.planned?.reps])).toEqual([[60, 12], [60, 12], [60, 12]]);
  });

  it('builds a warm-up ramp that stays above the bar and below the work', () => {
    expect(warmupPlan(100, 20, 'metric')).toEqual([
      { weightKg: 40, reps: 8 },
      { weightKg: 60, reps: 5 },
      { weightKg: 80, reps: 3 },
    ]);
    expect(warmupPlan(40, 20, 'metric').map((p) => p.weightKg)).toEqual([20, 30]);
    expect(warmupPlan(20, 20, 'metric')).toEqual([]);
    const e = addWarmups(entry('bench', [newSet('warmup'), newSet()]), warmupPlan(100, 20, 'metric'));
    expect(e.sets.map((s) => s.kind)).toEqual(['warmup', 'warmup', 'warmup', 'working']);
  });
});

describe('finishing', () => {
  it('keeps only what was done', () => {
    const w = finishWorkout(active(entry('bench', [set(60, 10), newSet()]), entry('curl', [newSet()])), NOW);
    expect(w.status).toBe('done');
    expect(w.entries).toHaveLength(1);
    expect(w.entries[0]?.sets).toHaveLength(1);
    expect(w.exerciseIds).toEqual(['bench']);
    expect(w.rest).toBeNull();
  });

  it('never ends before it started', () => {
    const w = active(entry('bench', [set(60, 10)]));
    expect(finishWorkout(w, w.startedAt - 5000).endedAt).toBe(w.startedAt);
  });

  it('records whether a suggestion was followed', () => {
    const history = [workout('2026-01-28', [entry('bench', [set(60, 12), set(60, 12), set(60, 12)])])];
    const start = startWorkout({ name: 'x', routine: routine(), now: NOW }, context({ history }));
    const go = (weightKg: number) =>
      finishWorkout(tick(start, 0, 0, { weightKg, reps: 8, seconds: null, meters: null }), NOW).entries[0]?.suggestions[0]?.status;
    expect(go(62.5)).toBe('accepted');
    expect(go(60)).toBe('changed');
  });

  it('can turn a workout into a routine and notices differences', () => {
    const r = routine({ items: [item({ sets: 2 }), item({ exerciseId: 'curl', sets: 1 })] });
    const done = finishWorkout(active(entry('bench', [set(20, 5, { kind: 'warmup' }), set(60, 10), set(60, 10)]), entry('curl', [set(10, 12)])), NOW);
    expect(differsFromRoutine(done, r)).toBe(false);
    const more = finishWorkout(active(entry('bench', [set(60, 10), set(60, 10), set(60, 10)]), entry('curl', [set(10, 12)])), NOW);
    expect(differsFromRoutine(more, r)).toBe(true);
    expect(itemsFromWorkout(more, r)[0]).toMatchObject({ id: r.items[0]?.id, sets: 3, repMin: 8, repMax: 12 });
  });
});

describe('rehab during a workout', () => {
  it('marks every set of a blocked exercise', () => {
    const p = plan({ phases: [phase({ limits: [{ id: 'l', type: 'block', exerciseId: 'squat', muscle: null, value: null, note: 'Not yet', createdAt: 0 }] })] });
    const rules = rulesForExercise(SQUAT, [p]);
    const w0 = active(buildEntry(SQUAT, null, context({ plans: [p] })));
    const e = w0.entries[0]!;
    expect(e.suggestions[0]).toMatchObject({ kind: 'blocked', reason: 'Not yet' });
    const w = completeSet(w0, e.id, e.sets[0]!.id, { weightKg: 20, reps: 5, seconds: null, meters: null }, { now: NOW, units: 'metric', rules, restSec: 0 });
    expect(w.entries[0]?.sets[0]?.limitWarnings).toEqual(['Your rehab plan blocks this exercise.']);
  });
});
