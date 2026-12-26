import { describe, expect, it } from 'vitest';
import {
  describeExtraWeight,
  describeReps,
  describeRest,
  describeSet,
  describeSets,
  describeTarget,
} from './describe';
import type { SetValues, WorkoutSet } from './types';
import { newSet } from './workoutOps';

const values = (v: Partial<SetValues>): SetValues => ({
  weightKg: null,
  reps: null,
  seconds: null,
  meters: null,
  ...v,
});
const done = (weightKg: number | null, reps: number, more: Partial<WorkoutSet> = {}): WorkoutSet => ({
  ...newSet(),
  weightKg,
  reps,
  completedAt: 1,
  ...more,
});

describe('one set in words', () => {
  it('says weight and reps in the unit of the user', () => {
    expect(describeSet(values({ weightKg: 80, reps: 8 }), 'weightReps', 'metric')).toBe('80 kg × 8');
    expect(describeSet(values({ weightKg: 102.05828, reps: 5 }), 'weightReps', 'imperial')).toBe('225 lb × 5');
  });

  it('says reps alone when there is no weight', () => {
    expect(describeSet(values({ reps: 12 }), 'reps', 'metric')).toBe('12 reps');
    expect(describeSet(values({ reps: 1 }), 'reps', 'metric')).toBe('1 rep');
    expect(describeSet(values({ weightKg: 0, reps: 9 }), 'reps', 'metric')).toBe('9 reps');
  });

  it('shows added weight and assistance', () => {
    expect(describeSet(values({ weightKg: 10, reps: 6 }), 'reps', 'metric')).toBe('+10 kg × 6');
    expect(describeSet(values({ weightKg: -20, reps: 6 }), 'reps', 'metric')).toBe('−20 kg × 6');
    expect(describeExtraWeight(null, 'metric')).toBe('');
  });

  it('shows time and distance', () => {
    expect(describeSet(values({ seconds: 45 }), 'time', 'metric')).toBe('0:45');
    expect(describeSet(values({ seconds: 45, weightKg: 10 }), 'time', 'metric')).toBe('0:45 with +10 kg');
    expect(describeSet(values({ meters: 2500, seconds: 750 }), 'cardio', 'metric')).toBe('2.5 km in 12:30');
    expect(describeSet(values({ meters: 2500 }), 'cardio', 'metric')).toBe('2.5 km');
  });
});

describe('several sets in one line', () => {
  it('joins sets with the same weight and leaves out warm-ups', () => {
    const sets = [done(40, 8, { kind: 'warmup' }), done(80, 8), done(80, 8), done(75, 9)];
    expect(describeSets(sets, 'weightReps', 'metric')).toBe('80 kg × 8, 8 · 75 kg × 9');
  });

  it('adds the word reps when there are only counts', () => {
    expect(describeSets([done(null, 12), done(null, 10)], 'reps', 'metric')).toBe('12, 10 reps');
    expect(describeSets([done(0, 12), done(0, 10)], 'reps', 'metric')).toBe('12, 10 reps');
    expect(describeSets([done(null, 12), done(5, 8)], 'reps', 'metric')).toBe('12 · +5 kg × 8');
  });

  it('keeps left and right apart', () => {
    const sets = [done(20, 10, { side: 'left' }), done(20, 12, { side: 'right' })];
    expect(describeSets(sets, 'weightReps', 'metric')).toBe('Left 20 kg × 10 · Right 20 kg × 12');
  });

  it('is empty for no sets', () => {
    expect(describeSets([], 'weightReps', 'metric')).toBe('');
  });
});

describe('targets and rests', () => {
  it('describes what to aim for', () => {
    const base = { sets: 3, repMin: null, repMax: null, seconds: null };
    expect(describeTarget({ ...base, repMin: 8, repMax: 12 })).toBe('3 × 8–12');
    expect(describeTarget({ ...base, repMin: 5, repMax: 5 })).toBe('3 × 5');
    expect(describeTarget({ ...base, seconds: 30 })).toBe('3 × 0:30');
    expect(describeTarget({ ...base, sets: 1 })).toBe('1 set');
    expect(describeReps(8, null)).toBe('from 8');
    expect(describeReps(null, 12)).toBe('up to 12');
  });

  it('describes rests', () => {
    expect(describeRest(0)).toBe('No rest');
    expect(describeRest(45)).toBe('45 s');
    expect(describeRest(90)).toBe('1:30 min');
  });
});
