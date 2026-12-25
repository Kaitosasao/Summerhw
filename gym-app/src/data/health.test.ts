import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { entry, set, workout } from '../../tests/fixtures';

const { db } = await import('./db');
const { deleteGoogleData, saveGoogleDays, saveGoogleWeights, saveManualDay, saveWorkoutHeart } = await import('./health');

beforeEach(async () => { await db.open(); });
afterEach(async () => { for (const t of db.tables) await t.clear(); });

describe('health data', () => {
  it('never replaces what the user typed in, but fills the gaps', async () => {
    await saveManualDay('2026-01-01', { restingHr: 55, hrvMs: null, sleepMin: null });
    await saveGoogleDays(new Map([['2026-01-01', { restingHr: 60, hrvMs: 40 }], ['2026-01-02', { sleepMin: 400 }]]));
    await saveGoogleDays(new Map([['2026-01-02', { sleepMin: 420, restingHr: 58 }]]));
    expect(await db.healthDays.get('2026-01-01')).toMatchObject({ restingHr: 55, hrvMs: 40, source: 'manual' });
    expect(await db.healthDays.get('2026-01-02')).toMatchObject({ restingHr: 58, sleepMin: 420, source: 'google' });
  });

  it('leaves days with an own weigh-in alone and adds nothing twice', async () => {
    await db.measurements.put({ id: 'm', kind: 'weight', customName: null, day: '2026-01-01', value: 70, note: '', source: 'manual', updatedAt: 0 });
    const weights = new Map([['2026-01-01', 99], ['2026-01-02', 71]]);
    await saveGoogleWeights(weights);
    await saveGoogleWeights(weights);
    expect((await db.measurements.toArray()).map((m) => [m.day, m.value]).sort()).toEqual([['2026-01-01', 70], ['2026-01-02', 71]]);
  });

  it('adds heart rate to a workout and takes it out again', async () => {
    const w = { ...workout('2026-01-01', [entry('bench', [set(60, 8)])]), id: 'w', status: 'done' as const, source: 'app' as const };
    const at = w.startedAt + 300_000;
    w.entries[0]!.sets[0]!.completedAt = at;
    await db.workouts.put(w);
    expect(await saveWorkoutHeart('w', [])).toBe(false);
    expect(await saveWorkoutHeart('w', [{ at: at - 5000, bpm: 140 }, { at: at + 60_000, bpm: 110 }])).toBe(true);
    expect((await db.workouts.get('w'))!.entries[0]!.sets[0]!.heart).toEqual({ peak: 140, after60: 110 });
    await deleteGoogleData();
    expect(await db.workouts.get('w')).toEqual(w);
    expect(await db.workoutHearts.count()).toBe(0);
  });
});
