import { describe, expect, it } from 'vitest';
import { csvLine, parseCsv, workoutsToCsv } from './csv';
import { mergeExercises } from './exercises';
import { detectLog, guessMetric, parseDate, readLog, toWorkouts } from './importLogs';
import { KG_PER_LB } from './units';

const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime();

const STRONG_A = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2025-03-01 18:51:52,"Evening, legs",1h 8m,"Squat (Barbell)",W,40.0,8,0,0,"","felt good",
2025-03-01 18:51:52,"Evening, legs",1h 8m,"Squat (Barbell)",1,80.0,5,0,0,"","felt good",8
2025-03-01 18:51:52,"Evening, legs",1h 8m,"Squat (Barbell)",F,80.0,4,0,0,"","felt good",
2025-03-01 18:51:52,"Evening, legs",1h 8m,"Squat (Barbell)",Rest Timer,0,0,0,120,"","felt good",
2025-03-01 18:51:52,"Evening, legs",1h 8m,"Pull Up (Assisted)",1,20,6,0,0,"","felt good",
2025-03-01 18:51:52,"Evening, legs",1h 8m,"Running",1,0,0,5,1500,"","felt good",
2025-03-01 18:51:52,"Evening, legs",1h 8m,"Plank",1,0,0,0,60,"","felt good",
`;

describe('dates', () => {
  it('reads every layout', () => {
    expect(parseDate('2020-12-30 18:51:52')).toBe(at(2020, 12, 30, 18, 51, 52));
    expect(parseDate('2020-12-30 6:51:52\u202Fpm')).toBe(at(2020, 12, 30, 18, 51, 52));
    expect(parseDate('22 Dec 2025, 08:00')).toBe(at(2025, 12, 22, 8));
    expect(parseDate('Oct 13, 2026, 12:05\u202FAM')).toBe(at(2026, 10, 13, 0, 5));
    expect(parseDate('26.01.2024, 18:03')).toBe(at(2024, 1, 26, 18, 3));
    expect(parseDate('2024/01/26 18:03')).toBe(at(2024, 1, 26, 18, 3));
    expect(parseDate('22 dez 2025, 08:00')).toBeNull();
    expect(parseDate('2025-02-31 10:00:00')).toBeNull();
  });
});

describe('Strong files', () => {
  it('reads the classic layout and asks for the unit', () => {
    expect(detectLog(STRONG_A)).toEqual({ source: 'strong', needsUnit: true });
    const { workouts, skippedRows } = readLog(STRONG_A, 'metric');
    expect(skippedRows).toBe(0);
    expect(workouts).toHaveLength(1);
    const [w] = workouts;
    expect(w).toMatchObject({ name: 'Evening, legs', note: 'felt good', startedAt: at(2025, 3, 1, 18, 51, 52) });
    expect((w!.endedAt - w!.startedAt) / 60000).toBe(68);
    expect(w!.entries.map((e) => e.name)).toEqual(['Squat (Barbell)', 'Pull Up (Assisted)', 'Running', 'Plank']);
    expect(w!.entries[0]!.sets.map((s) => [s.kind, s.weightKg, s.reps, s.rpe])).toEqual([
      ['warmup', 40, 8, null], ['working', 80, 5, 8], ['working', 80, 4, 10],
    ]);
    expect(w!.entries[1]!.sets[0]!.weightKg).toBe(-20);
    expect(w!.entries[2]!.sets[0]).toMatchObject({ meters: 5000, seconds: 1500, reps: null });
    expect(w!.entries.map((e) => guessMetric(e.name, e.sets))).toEqual(['weightReps', 'reps', 'cardio', 'time']);
    expect(readLog(STRONG_A, 'imperial').workouts[0]!.entries[0]!.sets[1]!.weightKg).toBeCloseTo(80 * KG_PER_LB);
  });

  it('reads unit columns, semicolons and decimal commas', () => {
    const b = `Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration
2025-03-01 10:00:00;A;Row;1;100;lbs;8;;;;0;;;45m
2025-03-01 10:00:00;A;Bike;1;;;;;2;mi.;600;;;45m`;
    expect(detectLog(b).needsUnit).toBe(false);
    const [w] = readLog(b, 'metric').workouts;
    expect(w!.entries[0]!.sets[0]!.weightKg).toBeCloseTo(45.359);
    expect(w!.entries[1]!.sets[0]!.meters).toBeCloseTo(3218.7, 1);
    const c = `"Workout #";"Date";"Workout Name";"Duration (sec)";"Exercise Name";"Set Order";"Weight (kg)";"Reps";"RPE";"Distance (meters)";"Seconds";"Notes";"Workout Notes"
"7";"2025-03-01 10:00:00";"A";"2700";"Row";"1";"45,36";"8";"7,5";"";"0";"";""
"7";"2025-03-01 10:00:00";"A";"2700";"Row";"Note";"";"";"";"";"";"elbows in";""`;
    const [v] = readLog(c, 'imperial').workouts;
    expect(v!.entries).toEqual([{ name: 'Row', note: 'elbows in', sets: [expect.objectContaining({ weightKg: 45.36, rpe: 7.5 })] }]);
    expect(v!.endedAt - v!.startedAt).toBe(2_700_000);
  });

  it('reads the newest layout, where a set has its own duration', () => {
    const d = `Date,Timezone,Workout,Workout Duration (s),Group,Exercise,Set,Weight (lb),Reps,RPE,Distance (ft),Duration (s),Rest Timer (s),Workout Notes,Exercise Notes
2026-12-01 10:00:00,Europe/Warsaw (+01:00),A,3600,,Plank,1,,,,,45,60,,
2026-12-01 10:00:00,Europe/Warsaw (+01:00),A,3600,,Bench,1,100,5,,,,60,,slow`;
    const [w] = readLog(d, 'metric').workouts;
    expect(w!.endedAt - w!.startedAt).toBe(3_600_000);
    expect(w!.entries[0]!.sets[0]!.seconds).toBe(45);
    expect(w!.entries[1]).toMatchObject({ note: 'slow' });
    expect(w!.entries[1]!.sets[0]!.weightKg).toBeCloseTo(45.359);
  });
});

describe('Hevy files', () => {
  const hevy = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Morning","22 Dec 2025, 08:00","22 Dec 2025, 08:37","","Bench Press (Barbell)",,"wide
grip",0,"warmup",20,10,,0,
"Morning","22 Dec 2025, 08:00","22 Dec 2025, 08:37","","Bench Press (Barbell)",,"wide
grip",1,"failure",60,8,,0,
"Morning","22 Dec 2025, 08:00","22 Dec 2025, 08:37","","Bench Press (Barbell)",,"wide
grip",2,"dropset",40,8,,0,9.5`;
  it('reads them', () => {
    const log = readLog(hevy, 'metric');
    expect(log.source).toBe('hevy');
    const [w] = log.workouts;
    expect(w!.entries).toHaveLength(1);
    expect(w!.entries[0]!.note).toBe('wide\ngrip');
    expect(w!.entries[0]!.sets.map((s) => [s.kind, s.rpe])).toEqual([['warmup', null], ['working', 10], ['drop', 9.5]]);
  });
  it('turns into workouts with a key that stays the same', () => {
    const log = readLog(hevy, 'metric');
    const make = () => toWorkouts(log, () => 'bench-press-barbell', () => 'weightReps')[0]!;
    expect(make().importKey).toBe(make().importKey);
    const w = make();
    expect(w.day).toBe('2025-12-22');
    expect(w.exerciseIds).toEqual(['bench-press-barbell']);
    const times = w.entries[0]!.sets.map((s) => s.completedAt!);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times.at(-1)).toBeLessThanOrEqual(w.endedAt!);
  });
  it('explains files it can’t use', () => {
    expect(() => detectLog('Date,Measurement Type,Value,Unit,Source\n')).toThrow('body measurements');
    expect(() => detectLog('Datum,Name\n')).toThrow('English');
    expect(() => detectLog('hello')).toThrow('Strong or Hevy');
    expect(() => readLog(hevy.replace(/Dec/g, 'Dez'), 'metric')).toThrow('English');
  });
});

describe('CSV', () => {
  it('reads and writes quotes, and keeps spreadsheets from running text', () => {
    expect(parseCsv('sep=;\r\na;"b ""x"";\nc"\r\n')).toEqual([['a', 'b "x";\nc']]);
    expect(csvLine(['a,b', 'say "hi"', null, 1.23456, '=1+1'])).toBe(`"a,b","say ""hi""",,1.235,'=1+1`);
  });
  it('writes a row per finished set', () => {
    const log = readLog(STRONG_A, 'metric');
    const text = workoutsToCsv(toWorkouts(log, (n) => n, () => 'weightReps'), mergeExercises([], [], []), 'metric');
    expect(parseCsv(text)).toHaveLength(7);
  });
});
