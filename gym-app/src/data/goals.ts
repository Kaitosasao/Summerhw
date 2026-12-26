import { dayKey } from '@/domain/dates';
import { replaceGoal } from '@/domain/goals';
import type { MuscleGoal } from '@/domain/types';
import { db, withDatabase } from './db';

/**
 * Set goals from today on. Older goals are kept with an end date, so charts
 * can show when the plan changed.
 */
export async function setGoals(goals: readonly MuscleGoal[]): Promise<void> {
  const today = dayKey();
  await withDatabase(() =>
    db.transaction('rw', db.goals, async () => {
      const saved = await db.goals.toArray();
      for (const goal of goals) {
        const { put, remove } = replaceGoal(saved, goal, today);
        await db.goals.bulkDelete(remove);
        await db.goals.bulkPut(put);
      }
    }),
  );
}
