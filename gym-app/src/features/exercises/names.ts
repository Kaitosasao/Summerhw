import type { BarType, Equipment, Metric } from '@/domain/types';

export const EQUIPMENT_NAMES: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  bodyweight: 'Bodyweight',
  kettlebell: 'Kettlebell',
  band: 'Band',
  other: 'Other',
};

export const METRIC_NAMES: Record<Metric, string> = {
  weightReps: 'Weight and reps',
  reps: 'Reps, with extra weight if you want',
  time: 'Time',
  cardio: 'Time and distance',
};

export const BAR_NAMES: Record<BarType, string> = {
  olympic: 'Straight bar',
  ez: 'EZ bar',
  trap: 'Trap bar',
};
