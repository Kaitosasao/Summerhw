import { MUSCLES, type Muscle, type MuscleWeights, type Region } from './types';

export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: 'Chest',
  upperBack: 'Upper back',
  lats: 'Lats',
  lowerBack: 'Lower back',
  frontDelts: 'Front delts',
  sideDelts: 'Side delts',
  rearDelts: 'Rear delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  obliques: 'Obliques',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  adductors: 'Inner thighs',
  abductors: 'Outer hips',
  calves: 'Calves',
  neck: 'Neck',
};

export const MUSCLE_REGION: Record<Muscle, Region> = {
  chest: 'upper',
  upperBack: 'upper',
  lats: 'upper',
  lowerBack: 'core',
  frontDelts: 'upper',
  sideDelts: 'upper',
  rearDelts: 'upper',
  biceps: 'upper',
  triceps: 'upper',
  forearms: 'upper',
  abs: 'core',
  obliques: 'core',
  quads: 'lower',
  hamstrings: 'lower',
  glutes: 'lower',
  adductors: 'lower',
  abductors: 'lower',
  calves: 'lower',
  neck: 'upper',
};

export const REGIONS: readonly Region[] = ['upper', 'core', 'lower'];

export const REGION_NAMES: Record<Region, string> = {
  upper: 'Upper body',
  core: 'Core',
  lower: 'Legs and glutes',
};

/**
 * Muscles most plans train on purpose. The others (neck, forearms, inner
 * thighs, outer hips) get work from bigger lifts, so by default the app tracks
 * them without nagging.
 */
export const MINOR_MUSCLES: ReadonlySet<Muscle> = new Set<Muscle>([
  'neck',
  'forearms',
  'adductors',
  'abductors',
  'obliques',
  'lowerBack',
]);

export function musclesIn(region: Region): Muscle[] {
  return MUSCLES.filter((m) => MUSCLE_REGION[m] === region);
}

/** Muscles with their weights, strongest first; ties keep the library order. */
export function rankedMuscles(muscles: MuscleWeights): [Muscle, number][] {
  return (Object.entries(muscles) as [Muscle, number][])
    .filter(([, w]) => w > 0)
    .sort((a, b) => b[1] - a[1]);
}

/** The muscle an exercise is mostly for. Null if it lists none (cardio). */
export function mainMuscle(muscles: MuscleWeights): Muscle | null {
  return rankedMuscles(muscles)[0]?.[0] ?? null;
}

/** Trained directly (weight 1 or more). */
export function directMuscles(muscles: MuscleWeights): Muscle[] {
  return rankedMuscles(muscles)
    .filter(([, w]) => w >= 1)
    .map(([m]) => m);
}

/** Helping muscles (weight under 1). */
export function helperMuscles(muscles: MuscleWeights): Muscle[] {
  return rankedMuscles(muscles)
    .filter(([, w]) => w < 1)
    .map(([m]) => m);
}

export function mainRegion(muscles: MuscleWeights): Region | null {
  const m = mainMuscle(muscles);
  return m ? MUSCLE_REGION[m] : null;
}
