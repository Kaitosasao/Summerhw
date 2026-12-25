import { navigate } from '@/app/router';
import { deleteWorkout, finishWorkout } from '@/data/workouts';
import { countDoneSets, countOpenSets } from '@/domain/sessions';
import type { Workout } from '@/domain/types';
import { attempt, confirm, toast } from '@/ui';

const UNDO = 'Undo';

export async function discard(workout: Workout): Promise<void> {
  const undo = await attempt('Couldn’t delete the workout.', () => deleteWorkout(workout.id));
  if (!undo) return;
  navigate('/', { replace: true });
  toast('Workout deleted.', {
    action: { label: UNDO, run: () => void attempt('Couldn’t bring it back.', undo) },
  });
}

/** Ask about anything unfinished, then close the workout and show the summary. */
export async function finish(workout: Workout, endedAt = Date.now()): Promise<void> {
  const done = countDoneSets(workout);
  if (done === 0) {
    const yes = await confirm({
      title: 'Nothing logged yet',
      body: 'There are no finished sets, so there’s nothing to save.',
      action: 'Delete workout',
      cancel: 'Keep training',
      danger: true,
    });
    if (yes) await discard(workout);
    return;
  }
  const open = countOpenSets(workout);
  if (
    open > 0 &&
    !(await confirm({
      title: 'Finish the workout?',
      body: `${open} ${open === 1 ? 'set isn’t' : 'sets aren’t'} ticked and won’t be saved. The ${done} you did ${done === 1 ? 'is' : 'are'} kept.`,
      action: 'Finish workout',
      cancel: 'Keep training',
    }))
  ) {
    return;
  }
  const saved = await attempt('Couldn’t finish the workout.', () => finishWorkout(workout.id, endedAt));
  if (saved) navigate(`/workout/summary/${saved.id}`, { replace: true });
}
