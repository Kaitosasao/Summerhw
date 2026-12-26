import { dayKey } from './dates';
import { newId } from './ids';
import { parseCsv } from './csv';
import { clampRpe } from './effort';
import type { Id, Metric, SetKind, Units, Workout, WorkoutSet } from './types';
import { KG_PER_LB, METERS_PER_MILE } from './units';

/**
 * Reads the CSV files Strong and Hevy export. Columns are found by name, never
 * by position, because both apps have changed their files over the years. See
 * notes/import-formats.md for the layouts.
 */

export interface ImportedSet {
  kind: SetKind;
  weightKg: number | null;
  reps: number | null;
  seconds: number | null;
  meters: number | null;
  rpe: number | null;
}

export interface ImportedWorkout {
  name: string;
  startedAt: number;
  endedAt: number;
  note: string;
  entries: { name: string; note: string; sets: ImportedSet[] }[];
}

export interface ImportedLog {
  source: 'strong' | 'hevy';
  workouts: ImportedWorkout[];
  /** Rows that couldn't be read, so nothing disappears without a word. */
  skippedRows: number;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseDate(input: string): number | null {
  const text = input.replace(/[\u202F\u00A0]/g, ' ').trim();
  const time = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?\.?m?\.?$/i.exec(text);
  let hour = time ? Number(time[1]) : 0;
  const half = time?.[4]?.toLowerCase();
  if (half) hour = (hour % 12) + (half === 'p' ? 12 : 0);
  const make = (y: number, m: number, d: number): number | null => {
    const at = new Date(y, m - 1, d, hour, Number(time?.[2] ?? 0), Number(time?.[3] ?? 0));
    return at.getMonth() === m - 1 && at.getDate() === d && hour < 24 ? at.getTime() : null;
  };
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text);
  if (m) return make(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text);
  if (m) return make(Number(m[3]), Number(m[2]), Number(m[1]));
  const month = (word: string) => MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1;
  m = /^(\d{1,2}) (\p{L}+)\.? (\d{4})/u.exec(text);
  if (m) return month(m[2] as string) ? make(Number(m[3]), month(m[2] as string), Number(m[1])) : null;
  m = /^(\p{L}+)\.? (\d{1,2}),? (\d{4})/u.exec(text);
  if (m) return month(m[1] as string) ? make(Number(m[3]), month(m[1] as string), Number(m[2])) : null;
  return null;
}

/** "2h 38m", "46m", "2706" (seconds) */
function parseDuration(text: string): number | null {
  const t = text.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const h = /(\d+)\s*h/i.exec(t);
  const m = /(\d+)\s*m/i.exec(t);
  const s = /(\d+)\s*s/i.exec(t);
  if (!h && !m && !s) return null;
  return Number(h?.[1] ?? 0) * 3600 + Number(m?.[1] ?? 0) * 60 + Number(s?.[1] ?? 0);
}

function parseAmount(text: string): number | null {
  const t = text.trim();
  if (t === '') return null;
  const n = Number(t.includes('.') ? t.replace(/,/g, '') : t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const MAX_SESSION = 6 * 3600;

class Rows {
  private readonly columns: Map<string, number>;
  constructor(head: readonly string[]) {
    this.columns = new Map(head.map((h, i) => [h.trim().toLowerCase(), i]));
  }
  has(name: string): boolean {
    return this.columns.has(name);
  }
  /** First of these columns that exists. */
  get(row: readonly string[], ...names: string[]): string {
    for (const n of names) {
      const i = this.columns.get(n);
      if (i !== undefined) return (row[i] ?? '').trim();
    }
    return '';
  }
}

export type LogKind = { source: 'strong' | 'hevy'; needsUnit: boolean };

/** Which app a file is from, and whether it leaves out if weights are kg or lb. */
export function detectLog(text: string): LogKind {
  const head = new Rows(parseCsv(text.slice(0, 5000))[0] ?? []);
  if (head.has('exercise_title') && head.has('start_time')) return { source: 'hevy', needsUnit: false };
  if (head.has('date') && head.has('measurement type')) {
    throw new Error('That’s Strong’s file with body measurements. Choose the one with workouts.');
  }
  if (head.has('date') && (head.has('exercise name') || head.has('exercise'))) {
    const known = ['weight (kg)', 'weight (lbs)', 'weight (lb)', 'weight unit'].some((c) => head.has(c));
    return { source: 'strong', needsUnit: !known };
  }
  if (head.has('datum') || head.has('fecha') || head.has('data')) {
    throw new Error('This file isn’t in English. Switch the other app to English and export again.');
  }
  throw new Error('This doesn’t look like a file from Strong or Hevy.');
}

export function readLog(text: string, unitIfUnknown: Units): ImportedLog {
  const { source } = detectLog(text);
  const [head = [], ...rows] = parseCsv(text);
  const cols = new Rows(head);
  const pounds =
    cols.has('weight (lbs)') || cols.has('weight (lb)') || cols.has('weight_lbs') ||
    (!cols.has('weight (kg)') && !cols.has('weight_kg') && unitIfUnknown === 'imperial');
  const workouts = new Map<string, ImportedWorkout>();
  let skippedRows = 0;
  let badDates = 0;

  for (const row of rows) {
    const dateText = cols.get(row, 'start_time', 'date');
    const exercise = cols.get(row, 'exercise_title', 'exercise name', 'exercise');
    const startedAt = parseDate(dateText);
    if (startedAt === null) {
      badDates += 1;
      skippedRows += 1;
      continue;
    }
    if (!exercise) {
      skippedRows += 1;
      continue;
    }
    const name = cols.get(row, 'title', 'workout name', 'workout') || 'Workout';
    const key = `${startedAt}|${name}`;
    let workout = workouts.get(key);
    if (!workout) {
      const end = source === 'hevy' ? parseDate(cols.get(row, 'end_time')) : null;
      const long =
        end !== null
          ? (end - startedAt) / 1000
          : (parseDuration(cols.get(row, 'duration (sec)', 'workout duration (s)', 'workout duration', 'duration')) ?? 0);
      workout = {
        name,
        startedAt,
        endedAt: startedAt + Math.min(MAX_SESSION, Math.max(0, long)) * 1000,
        note: cols.get(row, 'workout notes', 'description'),
        entries: [],
      };
      workouts.set(key, workout);
    }
    const order = cols.get(row, 'set order', 'set').toLowerCase();
    if (order === 'rest timer') continue;
    let entry = workout.entries.at(-1);
    if (!entry || entry.name !== exercise) {
      entry = { name: exercise, note: '', sets: [] };
      workout.entries.push(entry);
    }
    const note = cols.get(row, 'exercise_notes', 'exercise notes', 'notes');
    if (note && !`\n${entry.note}\n`.includes(`\n${note}\n`)) entry.note = [entry.note, note].filter(Boolean).join('\n');
    if (order === 'note') continue;

    const type = cols.get(row, 'set_type').toLowerCase();
    const failure = order === 'f' || type === 'failure';
    const rowUnit = cols.get(row, 'weight unit').toLowerCase();
    const inPounds = rowUnit ? rowUnit.startsWith('lb') : pounds;
    let weight = parseAmount(cols.get(row, 'weight_kg', 'weight_lbs', 'weight (kg)', 'weight (lbs)', 'weight (lb)', 'weight'));
    if (weight !== null) {
      if (inPounds) weight *= KG_PER_LB;
      // Both apps write help from a machine or band as a plain number.
      if (/assisted/i.test(exercise) && weight > 0) weight = -weight;
    }
    const positive = (n: number | null) => (n !== null && n > 0 ? n : null);
    const reps = positive(parseAmount(cols.get(row, 'reps')));
    // "Duration (s)" is the set's own time only in the file that also has a workout duration.
    const seconds = positive(
      parseAmount(cols.get(row, 'duration_seconds', 'seconds', ...(cols.has('workout duration (s)') ? ['duration (s)'] : []))),
    );
    let meters = positive(
      parseAmount(cols.get(row, 'distance_km', 'distance_miles', 'distance (meters)', 'distance (m)', 'distance (ft)', 'distance')),
    );
    if (meters !== null) {
      const per = cols.has('distance (meters)') || cols.has('distance (m)') ? 1
        : cols.has('distance (ft)') ? 0.3048
        : cols.has('distance_km') ? 1000
        : cols.has('distance_miles') ? METERS_PER_MILE
        : cols.get(row, 'distance unit') ? (/^mi/i.test(cols.get(row, 'distance unit')) ? METERS_PER_MILE : 1000)
        : unitIfUnknown === 'imperial' ? METERS_PER_MILE : 1000;
      meters *= per;
    }
    if (reps === null && seconds === null && meters === null) {
      skippedRows += 1;
      continue;
    }
    const rpe = positive(parseAmount(cols.get(row, 'rpe')));
    entry.sets.push({
      kind: order === 'w' || type === 'warmup' ? 'warmup' : order === 'd' || type === 'dropset' ? 'drop' : 'working',
      weightKg: weight,
      reps: reps === null ? null : Math.round(reps),
      seconds,
      meters,
      rpe: rpe !== null ? clampRpe(rpe) : failure ? 10 : null,
    });
  }
  const good = [...workouts.values()]
    .map((w) => ({ ...w, entries: w.entries.filter((e) => e.sets.length > 0) }))
    .filter((w) => w.entries.length > 0)
    .sort((a, b) => a.startedAt - b.startedAt);
  if (good.length === 0) {
    throw new Error(
      badDates > 0
        ? 'The dates in this file can’t be read. Switch the other app to English and export again.'
        : 'There are no workouts in this file.',
    );
  }
  return { source, workouts: good, skippedRows };
}

/** What an unknown exercise records, judging by what was logged. */
export function guessMetric(name: string, sets: readonly ImportedSet[]): Metric {
  if (sets.some((s) => s.meters !== null)) return 'cardio';
  if (sets.every((s) => s.reps === null)) return 'time';
  if (/assisted/i.test(name) || sets.every((s) => s.weightKg === null || s.weightKg === 0)) return 'reps';
  return 'weightReps';
}

export const importKey = (source: string, w: ImportedWorkout): string => `${source}|${w.startedAt}|${w.name}`;

/** Turns the file's workouts into the app's own, with each name pointing at an exercise. */
export function toWorkouts(log: ImportedLog, idFor: (name: string) => Id, metricOf: (id: Id) => Metric): Workout[] {
  return log.workouts.map((w): Workout => {
    const total = w.entries.reduce((n, e) => n + e.sets.length, 0);
    // The files don't say when each set was done, so spread them over the session.
    const gap = Math.max(1000, Math.min(180_000, (w.endedAt - w.startedAt) / (total + 1)));
    let n = 0;
    const entries = w.entries.map((e) => {
      const exerciseId = idFor(e.name);
      const plain = metricOf(exerciseId) !== 'weightReps';
      return {
        id: newId(),
        exerciseId,
        target: null,
        restSec: null,
        note: e.note,
        splitSides: false,
        suggestions: [],
        sets: e.sets.map((s): WorkoutSet => {
          n += 1;
          return {
            ...s,
            weightKg: plain && s.weightKg === 0 ? null : s.weightKg,
            id: newId(),
            side: null,
            planned: null,
            completedAt: Math.round(w.startedAt + gap * n),
            pain: null,
            note: '',
            limitWarnings: [],
            heart: null,
          };
        }),
      };
    });
    return {
      id: newId(),
      name: w.name,
      status: 'done',
      day: dayKey(w.startedAt),
      startedAt: w.startedAt,
      endedAt: Math.max(w.endedAt, w.startedAt),
      routineId: null,
      source: log.source,
      importKey: importKey(log.source, w),
      note: w.note,
      entries,
      painAfter: null,
      rest: null,
      exerciseIds: [...new Set(entries.map((e) => e.exerciseId))],
      updatedAt: Date.now(),
    };
  });
}
