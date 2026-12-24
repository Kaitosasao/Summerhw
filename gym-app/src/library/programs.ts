import type { Id, Program, Weekday } from '@/domain/types';

type Item = Program['routines'][number]['items'][number];

/** Exercise, sets, lowest and highest reps. Rest and method follow the user's goals. */
const reps = (exerciseId: Id, sets: number, repMin: number, repMax: number): Item => ({
  exerciseId,
  sets,
  repMin,
  repMax,
  seconds: null,
  targetRpe: null,
  restSec: null,
  method: null,
  note: '',
});
const hold = (exerciseId: Id, sets: number, seconds: number): Item => ({
  ...reps(exerciseId, sets, 0, 0),
  repMin: null,
  repMax: null,
  seconds,
});
/** Fixed reps, weight goes up each time they're all done. */
const heavy = (exerciseId: Id, sets: number, count: number): Item => ({
  ...reps(exerciseId, sets, count, count),
  method: 'linear',
});
const day = (name: string, weekdays: Weekday[], items: Item[]) => ({ name, weekdays, items });

/** Starter plans. Adding one copies its routines, which are then the user's own. */
export const PROGRAMS: Program[] = [
  {
    id: 'full-body-3',
    name: 'Full body, 3 days',
    summary: 'Every muscle three times a week. A good start, and easy to keep up when you miss a day.',
    daysPerWeek: 3,
    goal: 'general',
    routines: [
      day('Full body A', [1], [
        reps('squat-barbell', 3, 6, 10),
        reps('bench-press-barbell', 3, 6, 10),
        reps('row-cable', 3, 8, 12),
        reps('lateral-raise-dumbbell', 2, 10, 15),
        hold('plank', 3, 40),
      ]),
      day('Full body B', [3], [
        reps('rdl-barbell', 3, 6, 10),
        reps('overhead-press-dumbbell', 3, 8, 12),
        reps('lat-pulldown', 3, 8, 12),
        reps('leg-extension', 2, 10, 15),
        reps('calf-raise-machine', 3, 10, 15),
      ]),
      day('Full body C', [5], [
        reps('leg-press', 3, 8, 12),
        reps('incline-bench-dumbbell', 3, 8, 12),
        reps('row-dumbbell-single', 3, 8, 12),
        reps('leg-curl-seated', 3, 10, 15),
        reps('curl-dumbbell', 2, 10, 15),
        reps('pushdown-rope', 2, 10, 15),
      ]),
    ],
  },
  {
    id: 'upper-lower-4',
    name: 'Upper and lower, 4 days',
    summary: 'Two upper and two lower days, for building muscle with enough rest in between.',
    daysPerWeek: 4,
    goal: 'hypertrophy',
    routines: [
      day('Upper A', [1], [
        reps('bench-press-barbell', 4, 6, 10),
        reps('row-barbell', 4, 6, 10),
        reps('overhead-press-dumbbell', 3, 8, 12),
        reps('lat-pulldown', 3, 8, 12),
        reps('curl-dumbbell', 3, 10, 15),
        reps('pushdown-rope', 3, 10, 15),
      ]),
      day('Lower A', [2], [
        reps('squat-barbell', 4, 6, 10),
        reps('rdl-barbell', 3, 8, 12),
        reps('leg-extension', 3, 10, 15),
        reps('calf-raise-machine', 4, 10, 15),
        reps('crunch-cable', 3, 10, 15),
      ]),
      day('Upper B', [4], [
        reps('incline-bench-dumbbell', 4, 8, 12),
        reps('pull-up', 4, 5, 10),
        reps('row-cable', 3, 8, 12),
        reps('lateral-raise-dumbbell', 4, 10, 15),
        reps('face-pull', 3, 12, 15),
        reps('curl-incline', 2, 10, 15),
        reps('triceps-extension-cable', 2, 10, 15),
      ]),
      day('Lower B', [5], [
        reps('leg-press', 4, 8, 12),
        reps('hip-thrust-barbell', 3, 8, 12),
        reps('leg-curl-seated', 4, 10, 15),
        reps('calf-raise-seated', 3, 10, 15),
        reps('hanging-knee-raise', 3, 8, 15),
      ]),
    ],
  },
  {
    id: 'push-pull-legs-6',
    name: 'Push, pull, legs, 6 days',
    summary: 'High volume for people who like to train almost every day. Repeats twice a week.',
    daysPerWeek: 6,
    goal: 'hypertrophy',
    routines: [
      day('Push', [1, 4], [
        reps('bench-press-barbell', 4, 6, 10),
        reps('seated-press-dumbbell', 3, 8, 12),
        reps('cable-crossover', 3, 10, 15),
        reps('lateral-raise-dumbbell', 3, 10, 15),
        reps('pushdown-rope', 3, 10, 15),
      ]),
      day('Pull', [2, 5], [
        reps('lat-pulldown', 4, 8, 12),
        reps('row-chest-supported', 3, 8, 12),
        reps('face-pull', 3, 12, 15),
        reps('curl-barbell', 3, 8, 12),
        reps('curl-hammer', 2, 10, 15),
      ]),
      day('Legs', [3, 6], [
        reps('squat-barbell', 3, 6, 10),
        reps('rdl-barbell', 3, 8, 12),
        reps('leg-extension', 3, 10, 15),
        reps('leg-curl-seated', 3, 10, 15),
        reps('calf-raise-machine', 3, 10, 15),
      ]),
    ],
  },
  {
    id: 'strength-3',
    name: 'Strength basics, 3 days',
    summary: 'Few exercises, heavy sets of five, long rests. Add weight whenever all sets are done.',
    daysPerWeek: 3,
    goal: 'strength',
    routines: [
      day('Strength A', [1, 5], [
        heavy('squat-barbell', 4, 5),
        heavy('bench-press-barbell', 4, 5),
        heavy('row-barbell', 4, 5),
      ]),
      day('Strength B', [3], [
        heavy('deadlift-barbell', 3, 5),
        heavy('overhead-press-barbell', 4, 5),
        reps('pull-up', 4, 4, 8),
      ]),
    ],
  },
  {
    id: 'dumbbells-3',
    name: 'Dumbbells at home, 3 days',
    summary: 'Whole body with a pair of dumbbells and a bench.',
    daysPerWeek: 3,
    goal: 'general',
    routines: [
      day('Dumbbells A', [1, 5], [
        reps('squat-goblet', 3, 8, 12),
        reps('bench-press-dumbbell', 3, 8, 12),
        reps('row-dumbbell-single', 3, 8, 12),
        reps('lateral-raise-dumbbell', 3, 10, 15),
        hold('plank', 3, 40),
      ]),
      day('Dumbbells B', [3], [
        reps('rdl-dumbbell', 3, 8, 12),
        reps('overhead-press-dumbbell', 3, 8, 12),
        reps('split-squat-bulgarian', 3, 8, 12),
        reps('curl-dumbbell', 3, 10, 15),
        reps('triceps-extension-dumbbell', 3, 10, 15),
      ]),
    ],
  },
];
