import { addDays, startOfWeek } from './dates';
import type { DayKey, Routine, Weekday, Workout } from './types';

/** Finished workouts per week, oldest week first, empty weeks included. */
export function workoutsPerWeek(
  workouts: readonly Workout[],
  weekStartsOn: 0 | 1,
  weeks: number,
  today: DayKey,
): { week: DayKey; count: number }[] {
  const thisWeek = startOfWeek(today, weekStartsOn);
  return Array.from({ length: weeks }, (_, i) => {
    const week = addDays(thisWeek, (i - weeks + 1) * 7);
    const end = addDays(week, 6);
    return { week, count: workouts.filter((w) => w.day >= week && w.day <= end).length };
  });
}

/**
 * Weeks in a row with at least one workout. A week that has only just started
 * doesn't break the streak.
 */
export function weekStreak(days: readonly DayKey[], weekStartsOn: 0 | 1, today: DayKey): number {
  const weeks = new Set(days.map((d) => startOfWeek(d, weekStartsOn)));
  let week = startOfWeek(today, weekStartsOn);
  if (!weeks.has(week)) week = addDays(week, -7);
  let streak = 0;
  while (weeks.has(week)) {
    streak += 1;
    week = addDays(week, -7);
  }
  return streak;
}

/** How many days a week the user has routines planned for. */
export function plannedDaysPerWeek(routines: readonly Routine[]): number {
  return new Set(routines.flatMap((r) => r.weekdays)).size;
}

/** Routines planned for a weekday, in the user's order. */
export function routinesOn(routines: readonly Routine[], weekday: Weekday): Routine[] {
  return routines.filter((r) => r.weekdays.includes(weekday)).sort((a, b) => a.order - b.order);
}

/**
 * What to do next: a routine planned for today that isn't done yet, otherwise
 * the one after the routine done last.
 */
export function nextRoutine(
  routines: readonly Routine[],
  workouts: readonly Workout[],
  today: DayKey,
  weekday: Weekday,
): { routine: Routine; plannedToday: boolean } | null {
  if (routines.length === 0) return null;
  const ordered = [...routines].sort((a, b) => a.order - b.order);
  const doneToday = new Set(workouts.filter((w) => w.day === today).map((w) => w.routineId));
  const planned = routinesOn(ordered, weekday).find((r) => !doneToday.has(r.id));
  if (planned) return { routine: planned, plannedToday: true };

  const last = [...workouts]
    .filter((w) => w.routineId !== null && ordered.some((r) => r.id === w.routineId))
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  const index = last ? ordered.findIndex((r) => r.id === last.routineId) : -1;
  return { routine: ordered[(index + 1) % ordered.length] as Routine, plannedToday: false };
}
