import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mergeExercises } from '@/domain/exercises';
import { MUSCLES } from '@/domain/types';
import { LIBRARY, LIBRARY_BY_ID } from './exercises';
import { PROGRAMS } from './programs';
import { matchExerciseName, normalise, searchExercises } from './search';

const all = [...mergeExercises(LIBRARY, [], []).values()];
const names = (file: string) => readFileSync(`notes/${file}`, 'utf8').split('\n').filter(Boolean);

describe('exercise library', () => {
  it('has permanent, unique ids', () => {
    expect(LIBRARY_BY_ID.size).toBe(LIBRARY.length);
    for (const e of LIBRARY) expect(e.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(LIBRARY.length).toBeGreaterThanOrEqual(150);
  });

  it('never gives two exercises the same name or alias', () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const e of LIBRARY) {
      for (const n of new Set([e.name, ...e.aliases].map(normalise))) {
        if (seen.has(n)) clashes.push(`${n}: ${seen.get(n)} and ${e.id}`);
        seen.set(n, e.id);
      }
    }
    expect(clashes).toEqual([]);
  });

  it('gives every exercise a muscle and a cue, except cardio', () => {
    for (const e of LIBRARY) {
      expect(e.cue.length, e.id).toBeGreaterThan(5);
      if (e.metric !== 'cardio') expect(Object.values(e.muscles), e.id).toContain(1);
      if (e.bar) expect(e.equipment, e.id).toBe('barbell');
    }
  });

  it('trains every muscle directly', () => {
    for (const m of MUSCLES) expect(LIBRARY.some((e) => e.muscles[m] === 1), m).toBe(true);
  });

  it('recognises most names from other apps', () => {
    const share = (list: string[]) => list.filter((n) => matchExerciseName(n, all)).length / list.length;
    expect(share(names('names-strong.txt'))).toBeGreaterThan(0.85);
    expect(share(names('names-hevy.txt'))).toBeGreaterThan(0.6);
  });
});

describe('search', () => {
  const first = (q: string) => searchExercises(q, all)[0]?.id;

  it('puts the obvious answer first', () => {
    expect(first('bench press')).toBe('bench-press-barbell');
    expect(first('rdl')).toBe('rdl-barbell');
    expect(first('ohp')).toBe('overhead-press-barbell');
    expect(first('squat barb')).toBe('squat-barbell');
  });

  it('filters by muscle and equipment', () => {
    const found = searchExercises('', all, { muscle: 'chest', equipment: 'cable' });
    expect(found.length).toBeGreaterThan(1);
    expect(found.every((e) => e.equipment === 'cable' && (e.muscles.chest ?? 0) > 0)).toBe(true);
  });

  it('finds nothing for nonsense and hides archived exercises', () => {
    expect(searchExercises('zzzz', all)).toEqual([]);
    expect(searchExercises('plank', all.map((e) => ({ ...e, archived: true })))).toEqual([]);
    expect(matchExerciseName('Made Up Lift', all)).toBeNull();
  });
});

describe('starter programs', () => {
  it('only use exercises that exist, with sensible targets', () => {
    for (const p of PROGRAMS) {
      expect(new Set(p.routines.flatMap((r) => r.weekdays)).size, p.id).toBe(p.daysPerWeek);
      for (const item of p.routines.flatMap((r) => r.items)) {
        const e = LIBRARY_BY_ID.get(item.exerciseId);
        expect(e, item.exerciseId).toBeDefined();
        expect(item.seconds !== null, item.exerciseId).toBe(e?.metric === 'time');
        if (item.repMin !== null && item.repMax !== null) expect(item.repMin).toBeLessThanOrEqual(item.repMax);
      }
    }
  });
});
