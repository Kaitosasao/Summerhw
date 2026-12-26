import { addDays, dayKey, startOfWeek, timestampAt } from '../src/domain/dates.ts';
import { mergeExercises } from '../src/domain/exercises.ts';
import { currentGoals, makeGoal } from '../src/domain/goals.ts';
import { NO_RULES, rulesForExercise } from '../src/domain/rehab.ts';
import { defaultSettings } from '../src/domain/settings.ts';
import {
  addWarmups,
  completeSet,
  editSet,
  finishWorkout,
  mapEntry,
  startWorkout,
  warmupPlan,
} from '../src/domain/workoutOps.ts';
import type {
  AuditEntry,
  CheckIn,
  ClinicianReview,
  DayKey,
  Exercise,
  HealthDay,
  Id,
  Measurement,
  MeasurementKind,
  Milestone,
  MuscleGoal,
  RehabFlag,
  RehabPlan,
  Routine,
  RoutineItem,
  Settings,
  Weekday,
  Workout,
  WorkoutHeart,
} from '../src/domain/types.ts';
import { LIBRARY } from '../src/library/exercises.ts';
import { matchExerciseName } from '../src/library/search.ts';

/**
 * Made-up training history for screenshots, charts and speed tests. It plays
 * through real workouts with the app's own rules, so it also shows whether
 * those rules hold up over a long time. Never part of the published app.
 */

export interface SampleOptions {
  today?: DayKey;
  months?: number;
  /** Add a made-up rehab plan with check-ins. */
  rehab?: boolean;
  seed?: number;
}

export interface SampleData {
  settings: Settings;
  routines: Routine[];
  goals: MuscleGoal[];
  workouts: Workout[];
  workoutHearts: WorkoutHeart[];
  measurements: Measurement[];
  healthDays: HealthDay[];
  rehabPlans: RehabPlan[];
  checkIns: CheckIn[];
  rehabFlags: RehabFlag[];
  milestones: Milestone[];
  reviews: ClinicianReview[];
  audit: AuditEntry[];
}

/** Small seeded random generator, so every run gives the same data. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Exercise, sets, rep range, starting max in kg (or seconds / reps), growth per week. */
type Line = [name: string, sets: number, min: number, max: number, start: number, perWeek: number];

const DAYS: { name: string; weekday: Weekday; lines: Line[] }[] = [
  {
    name: 'Upper A',
    weekday: 1,
    lines: [
      ['Bench Press (Barbell)', 4, 6, 10, 82, 0.35],
      ['Bent Over Row (Barbell)', 3, 6, 10, 76, 0.3],
      ['Lateral Raise (Dumbbell)', 3, 10, 15, 13, 0.05],
      ['Triceps Rope Pushdown', 3, 10, 15, 32, 0.12],
      ['Bicep Curl (Barbell)', 3, 8, 12, 36, 0.12],
    ],
  },
  {
    name: 'Lower A',
    weekday: 2,
    lines: [
      ['Squat (Barbell)', 3, 5, 5, 105, 0.55],
      ['Romanian Deadlift (Barbell)', 3, 5, 5, 100, 0.5],
      ['Seated Leg Curl (Machine)', 3, 8, 12, 50, 0.15],
      ['Standing Calf Raise (Machine)', 3, 10, 15, 90, 0.3],
      ['Plank', 3, 0, 60, 45, 0.4],
    ],
  },
  {
    name: 'Upper B',
    weekday: 4,
    lines: [
      ['Overhead Press (Barbell)', 3, 6, 10, 52, 0.2],
      ['Pull Up', 3, 5, 10, 8, 0.05],
      ['Incline Bench Press (Dumbbell)', 3, 8, 12, 34, 0.12],
      ['Seated Row (Cable)', 3, 8, 12, 70, 0.22],
      ['Face Pull (Cable)', 3, 12, 15, 28, 0.08],
    ],
  },
  {
    name: 'Lower B',
    weekday: 5,
    lines: [
      ['Deadlift (Barbell)', 3, 5, 5, 130, 0.6],
      ['Leg Press', 3, 8, 12, 170, 0.8],
      ['Leg Extension (Machine)', 3, 10, 15, 55, 0.18],
      ['Hip Thrust (Barbell)', 3, 8, 12, 110, 0.5],
    ],
  },
];

export function sampleData(options: SampleOptions = {}): SampleData {
  const { today = dayKey(), months = 14, rehab = false, seed = 7 } = options;
  const rand = random(seed);
  const around = (middle: number, spread: number) => middle + (rand() + rand() + rand() - 1.5) * spread;
  let counter = 0;
  const id = (prefix: string): Id => `${prefix}-${(counter += 1)}`;

  const exercises = mergeExercises(LIBRARY, [], []);
  const all = [...exercises.values()];
  const find = (name: string): Exercise => {
    const match = matchExerciseName(name, all);
    if (!match) throw new Error(`Sample data: "${name}" isn't in the library`);
    return match;
  };

  const first = startOfWeek(addDays(today, -Math.round(months * 30.4)), 1);
  const made = timestampAt(first, '09:00');
  const settings: Settings = {
    ...defaultSettings('en-GB'),
    onboardedAt: made,
    rehabEnabled: rehab,
    lastBackupAt: timestampAt(addDays(today, -40), '20:00'),
  };

  const goals: MuscleGoal[] = (
    [
      ['chest', 'hypertrophy'],
      ['upperBack', 'hypertrophy'],
      ['lats', 'hypertrophy'],
      ['frontDelts', 'hypertrophy'],
      ['sideDelts', 'hypertrophy'],
      ['rearDelts', 'hypertrophy'],
      ['biceps', 'hypertrophy'],
      ['triceps', 'hypertrophy'],
      ['quads', 'strength'],
      ['hamstrings', 'strength'],
      ['glutes', 'strength'],
      ['calves', 'general'],
      ['abs', 'general'],
    ] as const
  ).map(([muscle, type]) => ({ ...makeGoal(muscle, type, first), id: id('goal'), bringUp: muscle === 'sideDelts' }));

  const routines: Routine[] = DAYS.map((day, order) => ({
    id: `sample-routine-${order}`,
    name: day.name,
    note: '',
    items: day.lines.map(([name, sets, min, max]): RoutineItem => {
      const exercise = find(name);
      const timed = exercise.metric === 'time';
      return {
        id: id('item'),
        exerciseId: exercise.id,
        sets,
        repMin: timed ? null : min,
        repMax: timed ? null : max,
        seconds: timed ? max : null,
        targetRpe: null,
        restSec: null,
        method: null,
        note: '',
      };
    }),
    weekdays: [day.weekday],
    order,
    programId: null,
    createdAt: made,
    updatedAt: made,
  }));

  const plans = rehab ? [samplePlan(today, find, id)] : [];
  const currentGoal = currentGoals(goals);
  const workouts: Workout[] = [];
  const workoutHearts: WorkoutHeart[] = [];

  for (let week = first, w = 0; week <= today; week = addDays(week, 7), w += 1) {
    // Now and then a holiday, and a few missed days.
    if (w % 19 === 18) continue;
    for (const [d, day] of DAYS.entries()) {
      const date = addDays(week, day.weekday - 1);
      if (date > today || rand() < 0.09) continue;
      let now = timestampAt(date, '17:30') + Math.round(around(20, 40)) * 60_000;
      if (now > Date.now()) continue;
      const context = {
        exercises,
        goals: currentGoal,
        plans,
        settings,
        history: workouts.slice(-60),
        today: date,
      };
      let workout = startWorkout({ name: day.name, routine: routines[d] as Routine, now }, context);
      const form = around(1, 0.05);

      for (const entry of workout.entries) {
        const line = day.lines.find(([name]) => find(name).id === entry.exerciseId) as Line;
        const exercise = exercises.get(entry.exerciseId) as Exercise;
        const [, , , , start, perWeek] = line;
        // Fast progress at first, slower later.
        const ability = (start + perWeek * 26 * Math.log1p(w / 26) * 1.6) * form;
        const planned = entry.sets[0]?.planned?.weightKg ?? null;
        const step = exercise.equipment === 'dumbbell' ? 2 : 2.5;
        const usual = Math.max(step, Math.round((ability * 0.72) / step) * step);
        const weight = exercise.metric === 'weightReps' ? (planned ?? usual) : null;

        if (exercise.compound && exercise.bar && weight !== null) {
          workout = mapEntry(workout, entry.id, (e) => addWarmups(e, warmupPlan(weight, 20, 'metric')));
        }
        const rules = plans.length > 0 ? rulesForExercise(exercise, plans) : NO_RULES;
        const sets = workout.entries.find((e) => e.id === entry.id)?.sets ?? [];
        for (const [i, set] of sets.entries()) {
          now += Math.round(around(exercise.compound ? 170 : 120, 50)) * 1000;
          const tired = 1 - 0.025 * i;
          let reps: number | null = null;
          let seconds: number | null = null;
          let left = 2;
          if (exercise.metric === 'time') seconds = Math.round((ability * tired) / 5) * 5;
          else if (exercise.metric === 'reps') {
            const most = Math.max(1, Math.round(ability * tired));
            reps = Math.max(1, most - 1);
            left = most - reps;
          } else if (set.kind === 'warmup') reps = set.planned?.reps ?? 5;
          else {
            const most = Math.max(1, Math.floor(30 * ((ability * tired) / (weight as number) - 1)));
            const goal = set.planned?.reps ?? line[3];
            reps = Math.max(1, Math.min(goal + (rand() < 0.15 ? 1 : 0), most));
            left = Math.max(0, most - reps);
          }
          const at = set.kind === 'warmup' ? (set.planned?.weightKg ?? weight) : weight;
          workout = completeSet(workout, entry.id, set.id, { weightKg: at, reps, seconds, meters: null }, {
            now,
            units: 'metric',
            rules,
            restSec: 0,
          });
          if (set.kind !== 'warmup' && rand() < 0.85) {
            const rpe = Math.min(10, Math.max(5, 10 - left + (rand() < 0.3 ? 0.5 : 0)));
            workout = editSet(workout, entry.id, set.id, { rpe }, { rules, units: 'metric' });
          }
        }
      }
      const done = finishWorkout(workout, now + 90_000);
      workouts.push({ ...done, id: `sample-workout-${workouts.length}` });
      if (date > addDays(today, -40)) workoutHearts.push(sampleHeart(workouts[workouts.length - 1] as Workout, rand));
    }
  }

  return {
    settings,
    routines,
    goals,
    workouts,
    workoutHearts,
    measurements: sampleMeasurements(first, today, around, rand, id),
    healthDays: sampleHealth(addDays(today, -120), today, around, rand),
    rehabPlans: plans,
    ...(plans[0]
      ? sampleRehabRecords(plans[0], today, id)
      : { checkIns: [], rehabFlags: [], milestones: [], reviews: [], audit: [] }),
  };
}

function sampleHeart(workout: Workout, rand: () => number): WorkoutHeart {
  const minutes = Math.round(((workout.endedAt as number) - workout.startedAt) / 60_000);
  const points: [number, number][] = [];
  let bpm = 92;
  for (let i = 0; i <= minutes * 2; i += 1) {
    const wave = Math.sin(i * 1.15) * 16 + (rand() - 0.5) * 8;
    bpm = bpm * 0.6 + (118 + wave) * 0.4;
    points.push([i * 30_000, Math.round(bpm)]);
  }
  const values = points.map((p) => p[1]);
  return {
    workoutId: workout.id,
    points,
    average: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
    max: Math.max(...values),
    updatedAt: workout.endedAt as number,
  };
}

function sampleMeasurements(
  first: DayKey,
  today: DayKey,
  around: (m: number, s: number) => number,
  rand: () => number,
  id: (p: string) => Id,
): Measurement[] {
  const out: Measurement[] = [];
  const add = (kind: MeasurementKind, day: DayKey, value: number) =>
    out.push({
      id: id('measurement'),
      kind,
      customName: null,
      day,
      value: Math.round(value * 10) / 10,
      note: '',
      source: 'manual',
      updatedAt: timestampAt(day, '07:30'),
    });
  let i = 0;
  for (let day = first; day <= today; day = addDays(day, 1), i += 1) {
    if (rand() < 0.45) add('weight', day, around(74 + i * 0.011, 1.1));
    if (i % 14 === 3) {
      add('armLeft', day, around(33.2 + i * 0.0045, 0.35));
      add('armRight', day, around(33.6 + i * 0.0045, 0.35));
      add('waist', day, around(81 + i * 0.002, 0.8));
    }
    if (i % 28 === 5) {
      add('chest', day, around(99 + i * 0.009, 0.8));
      add('thighLeft', day, around(54 + i * 0.004, 0.7));
      add('thighRight', day, around(55.5 + i * 0.004, 0.7));
    }
  }
  return out;
}

function sampleHealth(
  from: DayKey,
  today: DayKey,
  around: (m: number, s: number) => number,
  rand: () => number,
): HealthDay[] {
  const out: HealthDay[] = [];
  for (let day = from; day <= today; day = addDays(day, 1)) {
    if (rand() < 0.04) continue;
    out.push({
      day,
      restingHr: Math.round(around(57, 4)),
      hrvMs: Math.round(around(58, 18)),
      sleepMin: Math.round(around(432, 90)),
      source: 'google',
      updatedAt: timestampAt(day, '08:00'),
    });
  }
  return out;
}

function samplePlan(today: DayKey, find: (name: string) => Exercise, id: (p: string) => Id): RehabPlan {
  const start = addDays(today, -60);
  const at = timestampAt(start, '10:00');
  const phase = (name: string, from: DayKey, to: DayKey, approved: boolean) => ({
    id: id('phase'),
    name,
    startDay: from,
    endDay: to,
    approvedOn: approved ? from : null,
    painStop: 4,
    selfProgress: false,
    note: '',
    limits: [
      {
        id: id('limit'),
        type: 'block' as const,
        exerciseId: find('Squat (Barbell)').id,
        muscle: null,
        value: null,
        note: 'No free squats yet',
        createdAt: at,
      },
      {
        id: id('limit'),
        type: 'maxLoad' as const,
        exerciseId: find('Leg Press').id,
        muscle: null,
        value: 60,
        note: '',
        createdAt: at,
      },
      {
        id: id('limit'),
        type: 'maxRange' as const,
        exerciseId: null,
        muscle: 'quads' as const,
        value: 90,
        note: '',
        createdAt: at,
      },
    ],
    prescriptions: [
      {
        id: id('prescription'),
        exerciseId: find('Leg Press').id,
        sets: 3,
        repMin: 10,
        repMax: 12,
        seconds: null,
        loadKg: 50,
        restSec: 90,
        perWeek: 3,
        note: 'Slow on the way down',
        source: 'clinician' as const,
      },
    ],
  });
  const phases = [
    phase('Phase 1: calm it down', start, addDays(today, -25), true),
    phase('Phase 2: basic strength', addDays(today, -25), addDays(today, 20), true),
    phase('Phase 3: build up', addDays(today, 20), addDays(today, 80), false),
  ];
  return {
    id: 'sample-plan',
    injury: 'Sample knee plan',
    side: 'left',
    muscles: ['quads', 'hamstrings'],
    surgeryDay: addDays(today, -62),
    clinicianName: 'Sample Clinic',
    clinicianContact: '',
    status: 'active',
    nextReviewDay: addDays(today, 5),
    phases,
    currentPhaseId: phases[1]?.id ?? null,
    createdAt: at,
    updatedAt: at,
  };
}

function sampleRehabRecords(plan: RehabPlan, today: DayKey, id: (p: string) => Id) {
  const checkIns: CheckIn[] = [];
  for (let i = 50; i >= 1; i -= 1) {
    if (i % 9 === 0) continue;
    const day = addDays(today, -i);
    checkIns.push({
      id: `${plan.id}:${day}`,
      planId: plan.id,
      day,
      pain: Math.max(0, Math.round(i / 12 + ((i * 7) % 3) - 1)),
      swelling: i > 35 ? 'moderate' : i > 12 ? 'mild' : 'none',
      stiffness: i > 30 ? 'moderate' : 'mild',
      givingWay: false,
      locking: false,
      newInjury: false,
      sleepQuality: 3 + (i % 3) - 1,
      note: '',
      updatedAt: timestampAt(day, '09:00'),
    });
  }
  const milestone = (daysAgo: number, kind: Milestone['kind'], unit: string, left: number, right: number): Milestone => ({
    id: id('milestone'),
    planId: plan.id,
    day: addDays(today, -daysAgo),
    kind,
    customName: null,
    unit,
    left,
    right,
    source: 'clinician',
    note: '',
    updatedAt: timestampAt(addDays(today, -daysAgo), '10:00'),
  });
  return {
    checkIns,
    rehabFlags: [],
    milestones: [
      milestone(48, 'flexion', '°', 85, 140),
      milestone(30, 'flexion', '°', 110, 140),
      milestone(12, 'flexion', '°', 126, 141),
      milestone(30, 'quadStrength', 'kg', 21, 44),
      milestone(12, 'quadStrength', 'kg', 29, 45),
    ],
    reviews: [
      {
        id: id('review'),
        planId: plan.id,
        day: addDays(today, -25),
        summary: 'Good progress, moved to phase 2.',
        changes: 'Leg press up to 50 kg.',
        updatedAt: timestampAt(addDays(today, -25), '15:00'),
      },
    ],
    audit: [
      {
        id: id('audit'),
        planId: plan.id,
        at: plan.createdAt,
        actor: 'user' as const,
        summary: 'Plan created.',
        reason: '',
      },
      {
        id: id('audit'),
        planId: plan.id,
        at: timestampAt(addDays(today, -25), '15:10'),
        actor: 'clinician' as const,
        summary: 'Moved from “Phase 1: calm it down” to “Phase 2: basic strength”.',
        reason: 'Approved at the review.',
      },
    ],
  };
}
