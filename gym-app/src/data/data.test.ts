import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { completeSet } from '@/domain/workoutOps';
import { NO_RULES } from '@/domain/rehab';
import { makeGoal } from '@/domain/goals';
import type { Workout } from '@/domain/types';
import { ALL, checkIn, entry, item, phase, plan, routine, set, workout } from '../../tests/fixtures';

vi.mock('@/library/exercises', async () => {
  const { ALL: all } = await import('../../tests/fixtures');
  return { LIBRARY: all, LIBRARY_BY_ID: new Map(all.map((e) => [e.id, e])) };
});

const { db, isConnectionLost, reopen, TABLE_NAMES, withDatabase } = await import('./db');
const { combine, Live, snapshot } = await import('./live');
const stores = await import('./stores');
const { openData } = await import('./boot');
const workouts = await import('./workouts');
const routines = await import('./routines');
const exercises = await import('./exercises');
const { setGoals } = await import('./goals');
const { updateSettings } = await import('./settings');
const rehab = await import('./rehab');
const body = await import('./body');

/** Wait until a live store shows what we expect. */
async function until(check: () => boolean): Promise<void> {
  const end = Date.now() + 1500;
  while (!check()) {
    if (Date.now() > end) throw new Error('Timed out waiting for a store to update');
    await new Promise((r) => setTimeout(r, 5));
  }
}

beforeEach(async () => {
  await openData();
});

afterEach(async () => {
  for (const table of db.tables) await table.clear();
  await updateSettings({ onboardedAt: null });
  await until(
    () =>
      stores.activeWorkoutStore.get() === null &&
      stores.routinesStore.get()?.length === 0 &&
      stores.plansStore.get()?.length === 0 &&
      stores.goalRecordsStore.get()?.length === 0,
  );
});

const tick = (w: Workout, at: number, weightKg = 60, reps = 8) => {
  const e = w.entries[0]!;
  const s = e.sets.find((x) => x.completedAt === null)!;
  return completeSet(w, e.id, s.id, { weightKg, reps, seconds: null, meters: null }, {
    now: at,
    units: 'metric',
    rules: NO_RULES,
    restSec: 90,
  });
};

describe('database', () => {
  it('lists every table for backups', () => {
    expect([...TABLE_NAMES].sort()).toEqual(db.tables.map((t) => t.name).sort());
  });

  it('has no unique secondary indexes, which lose data on older iPhones', () => {
    for (const table of db.tables) {
      expect(table.schema.indexes.filter((i) => i.unique).map((i) => `${table.name}.${i.name}`)).toEqual([]);
    }
  });

  it('recognises the errors a phone throws after dropping the connection', () => {
    const lost = new Error('Connection to Indexed Database server lost. Refresh the page to try again');
    expect(isConnectionLost(lost)).toBe(true);
    expect(isConnectionLost({ name: 'UnknownError', message: '', inner: lost })).toBe(true);
    expect(isConnectionLost(new Error('Quota exceeded'))).toBe(false);
    expect(isConnectionLost(null)).toBe(false);
  });

  it('reopens once and tries again after the connection is lost', async () => {
    let calls = 0;
    const result = await withDatabase(async () => {
      calls += 1;
      if (calls === 1) throw new Error('Connection to Indexed Database server lost.');
      return await db.settings.count();
    });
    expect(result).toBe(1);
    expect(calls).toBe(2);
  });

  it('gives up on other errors straight away', async () => {
    let calls = 0;
    const run = withDatabase(async () => {
      calls += 1;
      throw new Error('Quota exceeded');
    });
    await expect(run).rejects.toThrow('Quota');
    expect(calls).toBe(1);
  });

  it('keeps showing changes after the database was reopened', async () => {
    await reopen();
    const saved = await routines.saveRoutine(routine({ name: 'After reopen' }));
    await until(() => stores.routinesStore.get()?.some((r) => r.id === saved.id) === true);
  });
});

describe('live stores', () => {
  it('recalculates a combined value only when a source changes', async () => {
    const a = new Live(async () => 1);
    const b = new Live(async () => 2);
    const work = vi.fn((x: number, y: number) => x + y);
    const sum = combine([a, b], work);
    expect(sum.get()).toBeUndefined();
    const stop = sum.subscribe(() => undefined);
    await Promise.all([a.load(), b.load()]);
    expect(sum.get()).toBe(3);
    expect(sum.get()).toBe(3);
    expect(work).toHaveBeenCalledTimes(1);
    a.set(5);
    expect(sum.get()).toBe(7);
    stop();
  });

  it('reports a failed first read, then recovers', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let broken = true;
    const store = new Live(async () => {
      if (broken) throw new Error('no');
      return 'ok';
    });
    await expect(store.load()).rejects.toThrow('no');
    broken = false;
    await until(() => store.get() === 'ok');
    expect(store.error()).toBeNull();
    expect(quiet).toHaveBeenCalled();
  });
});

describe('settings', () => {
  it('keeps saved values and fills in new ones with defaults', async () => {
    await db.settings.put({ id: 'app', units: 'imperial' } as never);
    const s = await updateSettings({ theme: 'dark' });
    expect(s.units).toBe('imperial');
    expect(s.theme).toBe('dark');
    expect(s.idleMinutes).toBe(10);
  });
});

describe('workouts', () => {
  it('starts from a routine with the last session filled in', async () => {
    const r = await routines.saveRoutine(routine({ items: [item({ sets: 2, repMin: 6, repMax: 10 })] }));
    await until(() => stores.routinesStore.get()?.length === 1);
    await db.workouts.put(workout('2026-01-05', [entry('bench', [set(60, 10), set(60, 10)])]));

    const w = await workouts.startWorkout({ routineId: r.id });
    expect(w.name).toBe('Push');
    expect(w.routineId).toBe(r.id);
    expect(w.entries[0]!.sets).toHaveLength(2);
    expect(w.entries[0]!.suggestions[0]!.basedOnDay).toBe('2026-01-05');
    expect(stores.activeWorkoutStore.get()?.id).toBe(w.id);
    expect(await db.workouts.get(w.id)).toEqual(w);
  });

  it('never has two workouts in progress', async () => {
    const [a, b] = await Promise.all([workouts.startWorkout(), workouts.startWorkout()]);
    expect(b.id).toBe(a.id);
    expect(await db.workouts.where('status').equals('active').count()).toBe(1);
    expect(a.routineId).toBeNull();
  });

  it('keeps every tap when several land at the same time', async () => {
    const w = await workouts.startWorkout({ items: [item({ sets: 5 })] });
    await Promise.all([1, 2, 3, 4, 5].map((n) => workouts.updateWorkout(w.id, (x) => tick(x, 1000 + n))));
    const saved = await db.workouts.get(w.id);
    expect(saved!.entries[0]!.sets.filter((s) => s.completedAt !== null)).toHaveLength(5);
    expect(stores.activeWorkoutStore.get()).toEqual(saved);
  });

  it('adds and swaps exercises and keeps the lookup list right', async () => {
    const w = await workouts.startWorkout({ items: [item({ sets: 2 })] });
    await workouts.addExercises(w.id, ['curl', 'does-not-exist']);
    let saved = (await db.workouts.get(w.id))!;
    expect(saved.exerciseIds).toEqual(['bench', 'curl']);
    await workouts.replaceExercise(w.id, saved.entries[1]!.id, 'pullup');
    saved = (await db.workouts.get(w.id))!;
    expect(saved.exerciseIds).toEqual(['bench', 'pullup']);
  });

  it('finishes, clears the active workout and logs what was done with suggestions', async () => {
    await db.workouts.put(workout('2026-01-05', [entry('bench', [set(60, 12), set(60, 12), set(60, 12)])]));
    const w = await workouts.startWorkout({ items: [item()] });
    await workouts.updateWorkout(w.id, (x) => tick(x, Date.now(), 100, 5));
    const done = await workouts.finishWorkout(w.id);
    expect(done!.status).toBe('done');
    expect(done!.entries[0]!.sets).toHaveLength(1);
    expect(stores.activeWorkoutStore.get()).toBeNull();
    const log = await db.suggestionLog.toArray();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ exerciseId: 'bench', workoutId: w.id, status: 'changed' });
    // Finishing twice must not add a second line.
    await workouts.finishWorkout(w.id);
    expect(await db.suggestionLog.count()).toBe(1);
  });

  it('deletes and brings back a workout with its heart rate', async () => {
    const w = workout('2026-01-05', [entry('bench', [set(60, 10)])]);
    await db.workouts.put(w);
    await db.workoutHearts.put({ workoutId: w.id, points: [[0, 90]], average: 90, max: 90, updatedAt: 0 });
    const undo = await workouts.deleteWorkout(w.id);
    expect(await db.workouts.count()).toBe(0);
    expect(await db.workoutHearts.count()).toBe(0);
    await undo!();
    expect(await db.workouts.get(w.id)).toEqual(w);
    expect(await db.workoutHearts.count()).toBe(1);
    expect(await workouts.deleteWorkout('nope')).toBeNull();
  });

  it('brings a discarded workout back as finished when another one is running', async () => {
    const first = await workouts.startWorkout({ items: [item()] });
    await workouts.updateWorkout(first.id, (x) => tick(x, Date.now()));
    const undo = await workouts.deleteWorkout(first.id);
    expect(stores.activeWorkoutStore.get()).toBeNull();
    const second = await workouts.startWorkout();
    await undo!();
    expect((await db.workouts.get(first.id))!.status).toBe('done');
    expect((await db.workouts.where('status').equals('active').toArray()).map((w) => w.id)).toEqual([second.id]);
  });
});

describe('exercises', () => {
  const own = { ...ALL[0]!, id: 'mine', name: 'My press', createdAt: 1 };

  it('applies changes on top of the built-in list', async () => {
    await exercises.updateExercisePrefs('bench', { note: 'Feet flat', muscles: { chest: 1 } });
    await until(() => snapshot(stores.exercisesStore).get('bench')?.note === 'Feet flat');
    const bench = snapshot(stores.exercisesStore).get('bench')!;
    expect(bench.muscles).toEqual({ chest: 1 });
    expect(bench.custom).toBe(false);
  });

  it('deletes an own exercise that was never used, and hides one that was', async () => {
    await exercises.saveCustomExercise(own);
    expect(await exercises.removeCustomExercise('mine')).toBe('deleted');
    expect(await db.exercises.count()).toBe(0);

    await exercises.saveCustomExercise(own);
    await db.workouts.put(workout('2026-01-05', [entry('mine', [set(60, 10)])]));
    expect(await exercises.removeCustomExercise('mine')).toBe('hidden');
    expect(await db.exercises.count()).toBe(1);
    expect((await db.exercisePrefs.get('mine'))!.archived).toBe(true);
  });
});

describe('routines', () => {
  it('orders, copies, deletes and restores', async () => {
    const a = await routines.saveRoutine(routine({ name: 'A' }));
    const b = await routines.saveRoutine(routine({ name: 'B' }));
    const c = await routines.duplicateRoutine(b);
    expect([a.order, b.order, c.order]).toEqual([0, 1, 2]);
    expect(c.name).toBe('B copy');
    expect(c.items[0]!.id).not.toBe(b.items[0]!.id);

    await routines.reorderRoutines([c.id, a.id, b.id]);
    await until(() => stores.routinesStore.get()?.map((r) => r.name).join() === 'B copy,A,B');
    // Saving an edit keeps its place.
    await routines.saveRoutine({ ...a, name: 'A2', order: 99 });
    await until(() => stores.routinesStore.get()?.map((r) => r.name).join() === 'B copy,A2,B');

    const undo = await routines.deleteRoutine(c.id);
    expect(await db.routines.count()).toBe(2);
    await undo!();
    expect(await db.routines.count()).toBe(3);
  });

  it('copies a program into own routines', async () => {
    const { id: _drop, ...bare } = item();
    const added = await routines.addProgram({
      id: 'full-body',
      name: 'Full body',
      summary: '',
      daysPerWeek: 2,
      goal: 'general',
      routines: [
        { name: 'Day A', weekdays: [1], items: [bare] },
        { name: 'Day B', weekdays: [4], items: [bare] },
      ],
    });
    expect(added.map((r) => [r.name, r.order, r.programId])).toEqual([
      ['Day A', 0, 'full-body'],
      ['Day B', 1, 'full-body'],
    ]);
    expect(added[0]!.items[0]!.id).toBeTruthy();
  });
});

describe('goals', () => {
  it('closes the old goal when a new one starts', async () => {
    await db.goals.put({ ...makeGoal('chest', 'general', '2026-01-01'), id: 'old' });
    await setGoals([makeGoal('chest', 'hypertrophy', '2026-02-01'), makeGoal('quads', 'strength', '2026-02-01')]);
    const all = await db.goals.toArray();
    expect(all).toHaveLength(3);
    expect(all.find((g) => g.id === 'old')!.endDay).not.toBeNull();
    await until(() => snapshot(stores.goalsStore).chest.type === 'hypertrophy');
    expect(snapshot(stores.goalsStore).quads.type).toBe('strength');
    expect(snapshot(stores.goalsStore).biceps.type).toBe('general');
  });
});

describe('rehab', () => {
  it('writes every plan change to its history', async () => {
    const p = plan({ id: 'p', phases: [phase({ id: 'one' }), phase({ id: 'two' })] });
    await rehab.createPlan(p, { actor: 'user', summary: 'Plan created' });
    const after = await rehab.changePlan('p', (x) => ({ ...x, currentPhaseId: 'two' }), {
      actor: 'clinician',
      summary: 'Moved to phase 2',
      reason: 'Test passed',
    });
    expect(after!.currentPhaseId).toBe('two');
    const audit = await db.audit.orderBy('at').toArray();
    expect(audit.map((a) => a.summary).sort()).toEqual(['Moved to phase 2', 'Plan created']);
    expect(await rehab.changePlan('gone', (x) => x, { actor: 'user', summary: 'x' })).toBeNull();
    expect(await db.audit.count()).toBe(2);
  });

  it('raises flags once, keeps handled ones and takes back corrected ones', async () => {
    const fresh = await rehab.saveCheckIn(checkIn('2026-03-01', { givingWay: true, swelling: 'severe' }));
    expect(fresh.map((f) => f.kind).sort()).toEqual(['givingWay', 'severeSwelling']);
    expect(await rehab.saveCheckIn(checkIn('2026-03-01', { givingWay: true, swelling: 'severe' }))).toEqual([]);

    await rehab.handleFlag(fresh.find((f) => f.kind === 'givingWay')!, 'Called');
    await rehab.saveCheckIn(checkIn('2026-03-01', { givingWay: false, swelling: 'mild' }));
    const left = await db.rehabFlags.toArray();
    expect(left.map((f) => f.kind)).toEqual(['givingWay']);
    expect(left[0]!.handledNote).toBe('Called');
    expect(await db.checkIns.count()).toBe(1);
  });

  it('notices rising pain when an earlier day is filled in later', async () => {
    await rehab.saveCheckIn(checkIn('2026-03-01', { pain: 1 }));
    await rehab.saveCheckIn(checkIn('2026-03-03', { pain: 5 }));
    expect(await db.rehabFlags.count()).toBe(0);
    const fresh = await rehab.saveCheckIn(checkIn('2026-03-02', { pain: 3 }));
    expect(fresh.map((f) => [f.kind, f.day])).toEqual([['risingPain', '2026-03-03']]);
    await rehab.deleteCheckIn((await db.checkIns.where('day').equals('2026-03-02').first())!);
    expect(await db.rehabFlags.count()).toBe(0);
  });

  it('deletes a plan with everything that belongs to it', async () => {
    await rehab.createPlan(plan({ id: 'p' }), { actor: 'user', summary: 'Plan created' });
    await rehab.saveCheckIn(checkIn('2026-03-01', { givingWay: true }));
    await rehab.saveCheckIn(checkIn('2026-03-01', { planId: 'other' }));
    await rehab.deletePlan('p');
    expect(await db.rehabPlans.count()).toBe(0);
    expect(await db.audit.count()).toBe(0);
    expect(await db.rehabFlags.count()).toBe(0);
    expect((await db.checkIns.toArray()).map((c) => c.planId)).toEqual(['other']);
  });
});

describe('body', () => {
  it('saves, deletes and restores a photo with its image', async () => {
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    const photo = {
      id: 'ph',
      day: '2026-01-01',
      angle: 'front' as const,
      note: '',
      bringUp: [],
      width: 3,
      height: 4,
      mime: 'image/jpeg',
      thumb: bytes,
      createdAt: 1,
    };
    await body.savePhoto(photo, bytes);
    await body.updatePhoto('ph', { note: 'Start' });
    const undo = await body.deletePhoto('ph');
    expect(await body.loadPhotoBytes('ph')).toBeNull();
    await undo!();
    expect((await db.photos.get('ph'))!.note).toBe('Start');
    expect(new Uint8Array((await body.loadPhotoBytes('ph'))!)).toEqual(new Uint8Array([1, 2, 3]));
  });
});
