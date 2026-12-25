import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Photo } from '@/domain/types';
import { entry, set, workout } from '../../tests/fixtures';

const { db } = await import('./db');
const { openData } = await import('./boot');
const { makeBackup, readBackup, restoreBackup } = await import('./backup');
const { countKnown, importLog } = await import('./imports');
const { readLog } = await import('@/domain/importLogs');
const { snapshot } = await import('./live');
const { exercisesStore } = await import('./stores');
const { updateSettings } = await import('./settings');

const bytes = (...n: number[]) => new Uint8Array(n).buffer as ArrayBuffer;
const photo: Photo = {
  id: 'p1', day: '2026-01-01', angle: 'front', note: 'hi', bringUp: ['calves'], width: 3, height: 4,
  mime: 'image/jpeg', thumb: bytes(1, 2, 3), createdAt: 1,
};
const done = () => ({ ...workout('2026-01-01', [entry('bench', [set(60, 8)])]), id: 'w1', status: 'done' as const });

beforeEach(async () => {
  await openData();
  await db.workouts.put(done());
  await db.photos.put(photo);
  await db.photoData.put({ id: 'p1', bytes: bytes(9, 8, 7, 6) });
  await updateSettings({ units: 'imperial', onboardedAt: 5 });
});
afterEach(async () => {
  for (const t of db.tables) await t.clear();
});

describe('backup', () => {
  it('brings everything back, pictures byte for byte', async () => {
    const before = await db.workouts.toArray();
    const file = await makeBackup(true);
    expect(file.name).toMatch(/\.zip$/);
    for (const t of db.tables) await t.clear();
    const backup = await readBackup(file);
    expect(backup).toMatchObject({ workouts: 1, photos: 1, hasPhotos: true });
    await restoreBackup(backup);
    expect(await db.workouts.toArray()).toEqual(before);
    const p = (await db.photos.get('p1')) as Photo;
    expect({ ...p, thumb: null }).toEqual({ ...photo, thumb: null });
    expect([...new Uint8Array(p.thumb)]).toEqual([1, 2, 3]);
    expect([...new Uint8Array((await db.photoData.get('p1'))!.bytes)]).toEqual([9, 8, 7, 6]);
    expect(await db.settings.get('app')).toMatchObject({ units: 'imperial', onboardedAt: 5, lastBackupAt: backup.createdAt });
  });

  it('leaves photos on the phone alone when the file has none', async () => {
    const file = await makeBackup(false);
    expect(await file.text()).not.toContain('photoData');
    await db.workouts.clear();
    await restoreBackup(await readBackup(file));
    expect(await db.workouts.count()).toBe(1);
    expect(await db.photos.count()).toBe(1);
  });

  it('refuses broken files and changes nothing', async () => {
    const good = JSON.parse(await (await makeBackup(false)).text());
    const bad = (change: (x: typeof good) => void) => {
      const copy = structuredClone(good);
      change(copy);
      return readBackup(new Blob([JSON.stringify(copy)]));
    };
    await expect(readBackup(new Blob(['nope']))).rejects.toThrow('isn’t a');
    await expect(readBackup(new Blob(['PK broken']))).rejects.toThrow('damaged');
    await expect(bad((x) => { x.app = 'other'; })).rejects.toThrow('isn’t a');
    await expect(bad((x) => { x.format = 99; })).rejects.toThrow('newer version');
    await expect(bad((x) => { delete x.tables.workouts[0].id; })).rejects.toThrow('damaged');
    await expect(bad((x) => { x.tables.workouts[0].entries = null; })).rejects.toThrow('damaged');
    await expect(bad((x) => { delete x.tables.settings; })).rejects.toThrow('damaged');
    expect(await db.workouts.count()).toBe(1);
  });
});

describe('importing twice', () => {
  it('adds nothing the second time', async () => {
    const log = readLog(
      'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n' +
        '2025-03-01 10:00:00,A,1h,Odd Lift,1,50,5,0,0,,,\n2025-03-02 10:00:00,B,1h,Bench,1,60,5,0,0,,,',
      'metric',
    );
    const chosen = new Map([['Bench', 'bench-press-barbell']]);
    expect(await importLog(log, chosen, snapshot(exercisesStore))).toEqual({ added: 2, skipped: 0, created: 1 });
    expect((await db.exercises.toArray()).map((e) => e.name)).toEqual(['Odd Lift']);
    expect(await countKnown(log)).toBe(2);
    expect(await importLog(log, chosen, snapshot(exercisesStore))).toEqual({ added: 0, skipped: 2, created: 0 });
    expect(await db.workouts.count()).toBe(3);
    expect(await db.exercises.count()).toBe(1);
  });
});
