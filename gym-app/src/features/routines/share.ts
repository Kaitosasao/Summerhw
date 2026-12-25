import { newId } from '@/domain/ids';
import type { CustomExercise, Exercise, Id, MuscleWeights, Routine, RoutineItem, Weekday } from '@/domain/types';
import { EQUIPMENT, MUSCLES } from '@/domain/types';
import { LIBRARY_BY_ID } from '@/library/exercises';

/** A routine as a file, to send to a friend or keep. */

const KIND = 'gym-app-routine';

interface RoutineFile {
  kind: typeof KIND;
  version: 1;
  routine: { name: string; note: string; weekdays: Weekday[]; items: Omit<RoutineItem, 'id'>[] };
  /** Exercises the sender made themselves, so the receiver gets them too. */
  exercises: CustomExercise[];
}

const safeName = (name: string) => name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'Routine';

export function routineFile(routine: Routine, exercises: ReadonlyMap<Id, Exercise>): File {
  const used = [...new Set(routine.items.map((i) => i.exerciseId))]
    .map((id) => exercises.get(id))
    .filter((e): e is Exercise => e !== undefined && e.custom);
  const data: RoutineFile = {
    kind: KIND,
    version: 1,
    routine: {
      name: routine.name,
      note: routine.note,
      weekdays: routine.weekdays,
      items: routine.items.map(({ id: _id, ...item }) => item),
    },
    exercises: used.map((e) => ({
      id: e.id,
      name: e.name,
      equipment: e.equipment,
      metric: e.metric,
      compound: e.compound,
      unilateral: e.unilateral,
      muscles: e.muscles,
      bar: e.bar,
      aliases: e.aliases,
      cue: e.cue,
      createdAt: 0,
    })),
  };
  return new File([JSON.stringify(data, null, 2)], `${safeName(routine.name)}.json`, { type: 'application/json' });
}

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const whole = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null;

function readExercise(raw: unknown): CustomExercise | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !text(raw.name, 100).trim()) return null;
  const muscles: MuscleWeights = {};
  if (isObject(raw.muscles)) {
    for (const m of MUSCLES) {
      const weight = raw.muscles[m];
      if (typeof weight === 'number' && weight > 0 && weight <= 1) muscles[m] = weight;
    }
  }
  const metric = (['weightReps', 'reps', 'time', 'cardio'] as const).find((m) => m === raw.metric);
  return {
    id: raw.id,
    name: text(raw.name, 100).trim(),
    equipment: EQUIPMENT.find((e) => e === raw.equipment) ?? 'other',
    metric: metric ?? 'weightReps',
    compound: raw.compound === true,
    unilateral: raw.unilateral === true,
    muscles,
    bar: (['olympic', 'ez', 'trap'] as const).find((b) => b === raw.bar) ?? null,
    aliases: [],
    cue: text(raw.cue, 500),
    createdAt: Date.now(),
  };
}

/** Reads a routine file someone sent. Checks every field: it can come from anywhere. */
export function readRoutineFile(
  content: string,
  known: ReadonlyMap<Id, Exercise>,
): { routine: Pick<Routine, 'name' | 'note' | 'weekdays' | 'items'>; exercises: CustomExercise[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    throw new Error('This isn’t a routine file.');
  }
  if (!isObject(raw) || raw.kind !== KIND || !isObject(raw.routine)) throw new Error('This isn’t a routine file.');
  if (raw.version !== 1) throw new Error('This routine comes from a newer version of the app. Update the app first.');
  const { routine } = raw;
  const sent = (Array.isArray(raw.exercises) ? raw.exercises : [])
    .map(readExercise)
    .filter((e): e is CustomExercise => e !== null);

  const needed: CustomExercise[] = [];
  const items = (Array.isArray(routine.items) ? routine.items.slice(0, 60) : []).flatMap((item): RoutineItem[] => {
    if (!isObject(item) || typeof item.exerciseId !== 'string') return [];
    const id = item.exerciseId;
    const custom = sent.find((e) => e.id === id);
    if (!LIBRARY_BY_ID.has(id) && !known.has(id)) {
      if (!custom) return [];
      if (!needed.includes(custom)) needed.push(custom);
    }
    const repMin = whole(item.repMin, 1, 999);
    const repMax = whole(item.repMax, 1, 999);
    return [
      {
        id: newId(),
        exerciseId: id,
        sets: whole(item.sets, 1, 20) ?? 3,
        repMin: repMin !== null && repMax !== null ? Math.min(repMin, repMax) : repMin,
        repMax: repMin !== null && repMax !== null ? Math.max(repMin, repMax) : repMax,
        seconds: whole(item.seconds, 1, 36_000),
        targetRpe: typeof item.targetRpe === 'number' && item.targetRpe >= 5 && item.targetRpe <= 10 ? item.targetRpe : null,
        restSec: whole(item.restSec, 0, 3600),
        method: (['repRange', 'linear', 'manual'] as const).find((m) => m === item.method) ?? null,
        note: text(item.note, 2000),
      },
    ];
  });
  if (items.length === 0) throw new Error('There are no exercises in this file.');
  const weekdays = (Array.isArray(routine.weekdays) ? routine.weekdays : []).filter(
    (d): d is Weekday => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6,
  );
  return {
    routine: {
      name: text(routine.name, 100).trim() || 'Routine',
      note: text(routine.note, 2000),
      weekdays: [...new Set(weekdays)],
      items,
    },
    exercises: needed,
  };
}
