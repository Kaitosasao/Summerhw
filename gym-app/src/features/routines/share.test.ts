import { describe, expect, it } from 'vitest';
import { blankRoutine } from '@/data/routines';
import type { Exercise } from '@/domain/types';
import { mergeExercises } from '@/domain/exercises';
import { LIBRARY } from '@/library/exercises';
import { readRoutineFile, routineFile } from './share';

const item = (exerciseId: string) => ({
  id: 'x', exerciseId, sets: 3, repMin: 8, repMax: 12, seconds: null, targetRpe: 8, restSec: 90, method: null, note: 'slow',
});
const mine = {
  id: 'my-own', name: 'Sled push', equipment: 'other' as const, metric: 'cardio' as const, compound: true,
  unilateral: false, muscles: { quads: 1 }, bar: null, aliases: [], cue: '', createdAt: 5,
};
const library = mergeExercises(LIBRARY, [], []) as ReadonlyMap<string, Exercise>;
const withMine = mergeExercises(LIBRARY, [mine], []) as ReadonlyMap<string, Exercise>;

describe('routine files', () => {
  it('survives the trip, including exercises the sender made', async () => {
    const routine = { ...blankRoutine('Legs / day', [item('squat-barbell'), item('my-own')]), weekdays: [1 as const] };
    const file = routineFile(routine, withMine);
    expect(file.name).toBe('Legs  day.json');
    const got = readRoutineFile(await file.text(), library);
    expect(got.routine.name).toBe('Legs / day');
    expect(got.routine.weekdays).toEqual([1]);
    expect(got.routine.items.map(({ id: _id, ...i }) => i)).toEqual(routine.items.map(({ id: _id, ...i }) => i));
    expect(got.exercises.map((e) => e.name)).toEqual(['Sled push']);
    // Someone who already has the exercise doesn't get it twice.
    expect(readRoutineFile(await file.text(), withMine).exercises).toEqual([]);
  });

  it('refuses other files and repairs odd values', () => {
    expect(() => readRoutineFile('hello', library)).toThrow('isn’t a routine file');
    expect(() => readRoutineFile('{"kind":"other"}', library)).toThrow('isn’t a routine file');
    const odd = { kind: 'gym-app-routine', version: 1, routine: { name: 5, weekdays: [1, 9, 1], items: [
      { exerciseId: 'squat-barbell', sets: 9999, repMin: 12, repMax: 5, note: 3 }, { exerciseId: 'nope' }, null,
    ] } };
    const got = readRoutineFile(JSON.stringify(odd), library).routine;
    expect(got).toMatchObject({ name: 'Routine', weekdays: [1] });
    expect(got.items).toHaveLength(1);
    expect(got.items[0]).toMatchObject({ sets: 20, repMin: 5, repMax: 12, note: '' });
  });
});
