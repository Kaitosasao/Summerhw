import { navigate } from '@/app/router';
import { allowSound } from '@/app/sound';
import { activeWorkoutStore } from '@/data/stores';
import { startWorkout, type StartOptions } from '@/data/workouts';
import { attempt, toast } from '@/ui';

/** Start a workout from a tap and open it. If one is running, that one opens. */
export async function start(options: StartOptions = {}): Promise<void> {
  // Phones only let an app make sound later if a tap allowed it first.
  allowSound();
  const running = activeWorkoutStore.get();
  const workout = await attempt('Couldn’t start the workout.', () => startWorkout(options));
  if (!workout) return;
  navigate('/workout');
  if (running) toast(`${running.name} was still going. Finish it first.`);
}
