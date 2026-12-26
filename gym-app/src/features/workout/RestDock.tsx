import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { snapshot } from '@/data/live';
import { plansStore, useExercises, usePlans, useSettings } from '@/data/stores';
import { exerciseOr } from '@/domain/exercises';
import { rulesForExercise } from '@/domain/rehab';
import { isDone } from '@/domain/sessions';
import type { Exercise, Id, Workout, WorkoutEntry, WorkoutSet } from '@/domain/types';
import { formatClock } from '@/domain/units';
import * as ops from '@/domain/workoutOps';
import { askReason, attempt, Button, Chips, confirm, IconButton, useNow } from '@/ui';
import styles from './Editor.module.css';
import { noteInPlans, type Log } from './log';
import { EffortChips } from './useEditor';

/** How long "rest over" stays up, and how long a set can still be rated here. */
const OVER_MS = 5 * 60_000;
const RATE_MS = 4 * 60_000;

interface Last {
  entry: WorkoutEntry;
  set: WorkoutSet;
}

function lastDone(workout: Workout): Last | null {
  let last: Last | null = null;
  for (const entry of workout.entries) {
    for (const set of entry.sets) {
      if (isDone(set) && (!last || (set.completedAt as number) > (last.set.completedAt as number))) last = { entry, set };
    }
  }
  return last;
}

function upNext(workout: Workout, exercises: ReadonlyMap<Id, Exercise>): string {
  const from = workout.rest ? workout.entries.findIndex((e) => e.id === workout.rest?.entryId) : 0;
  const order = [...workout.entries.slice(Math.max(0, from)), ...workout.entries.slice(0, Math.max(0, from))];
  const next = order.find((e) => e.sets.some((s) => !isDone(s)));
  return next ? `Next: ${exerciseOr(exercises, next.exerciseId).name}` : 'That was the last set';
}

/**
 * Below the workout: how much rest is left, and quick questions about the set
 * that was just done.
 */
export function RestDock({ workout, log }: { workout: Workout; log: Log }) {
  const now = useNow(250);
  const settings = useSettings();
  const exercises = useExercises();
  const plans = usePlans();
  const [skipped, setSkipped] = useState<Id | null>(null);
  const { rest } = workout;
  const last = lastDone(workout);

  const showRest = rest !== null && now - rest.endsAt < OVER_MS;
  const exercise = last ? exerciseOr(exercises, last.entry.exerciseId) : null;
  const rules = exercise ? rulesForExercise(exercise, plans) : null;
  const recent =
    last !== null &&
    last.set.kind !== 'warmup' &&
    exercise?.metric !== 'cardio' &&
    skipped !== last.set.id &&
    now - (last.set.completedAt as number) < RATE_MS;
  const askPain = recent && rules?.painStop !== null && last.set.pain === null;
  const askEffort = recent && last.set.rpe === null;
  if (!showRest && !askPain && !askEffort) return null;

  const change = (fn: (w: Workout) => Workout) => void attempt('Couldn’t save that.', () => log.change(fn));
  const left = rest ? Math.ceil((rest.endsAt - now) / 1000) : 0;
  const total = rest ? (rest.endsAt - rest.startedAt) / 1000 : 1;

  const ratePain = async (pain: number) => {
    if (!last || !exercise || !rules) return;
    const { entry, set } = last;
    await attempt('Couldn’t save that.', () =>
      log.change((w) => ops.editSet(w, entry.id, set.id, { pain }, { rules, units: settings.units })),
    );
    if (rules.painStop !== null && pain >= rules.painStop) await stopForPain(log, entry, exercise, pain, rules.painStop);
  };

  return (
    <div className={styles.dock} data-dock>
      {showRest && (
        <>
          <div className={styles.restRow}>
            <p className={`display num ${styles.count} ${left <= 0 ? styles.over : ''}`} role="timer">
              {left > 0 ? formatClock(left) : 'Rest over'}
              <small>{upNext(workout, exercises)}</small>
            </p>
            {left > 0 && (
              <>
                <Button aria-label="15 seconds less" onClick={() => change((w) => ops.adjustRest(w, -15, Date.now()))}>
                  −15
                </Button>
                <Button aria-label="15 seconds more" onClick={() => change((w) => ops.adjustRest(w, 15, Date.now()))}>
                  +15
                </Button>
              </>
            )}
            <Button variant={left > 0 ? 'secondary' : 'primary'} onClick={() => change((w) => ({ ...w, rest: null }))}>
              {left > 0 ? 'Skip' : 'OK'}
            </Button>
          </div>
          {left > 0 && (
            <div className={styles.track} aria-hidden>
              <div style={{ transform: `scaleX(${Math.min(1, left / total)})` }} />
            </div>
          )}
        </>
      )}
      {askPain && (
        <div>
          <p className={styles.question}>Pain during that set, 0 to 10?</p>
          <Chips
            label="Pain during that set"
            options={Array.from({ length: 11 }, (_, i) => ({ value: i, label: String(i) }))}
            isOn={() => false}
            onToggle={(pain) => void ratePain(pain)}
          />
        </div>
      )}
      {!askPain && askEffort && last && rules && (
        <div>
          <p className={styles.question}>
            {settings.effortScale === 'rir' ? 'How many more reps could you have done?' : 'How hard was that set?'}
          </p>
          <div className={styles.restRow}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <EffortChips
                scale={settings.effortScale}
                value={null}
                onChange={(rpe) =>
                  change((w) => ops.editSet(w, last.entry.id, last.set.id, { rpe }, { rules, units: settings.units }))
                }
              />
            </div>
            <IconButton label="Skip rating this set" onClick={() => setSkipped(last.set.id)}>
              <X size={20} aria-hidden />
            </IconButton>
          </div>
        </div>
      )}
      {rest !== null && left <= 0 && (
        <span className="sr-only" role="status">
          <Check aria-hidden /> Rest is over
        </span>
      )}
    </div>
  );
}

/** Pain reached the clinician's stop level. Carrying on takes a reason. */
export async function stopForPain(
  log: Log,
  entry: WorkoutEntry,
  exercise: Exercise,
  pain: number,
  painStop: number,
): Promise<void> {
  const stop = async () => {
    await attempt('Couldn’t save that.', () =>
      log.change((w) => ({
        ...ops.mapEntry(w, entry.id, (e) => ({ ...e, sets: e.sets.filter(isDone) })),
        rest: null,
      })),
    );
  };
  const summary = `Pain ${pain} of 10 on ${exercise.name}, at or over the stop level of ${painStop}.`;
  const yes = await confirm({
    title: 'Stop this exercise',
    body: `You rated the pain ${pain} out of 10. Your plan says to stop at ${painStop}. Contact your clinician if the pain persists.`,
    action: 'Stop this exercise',
    cancel: 'Carry on anyway',
    danger: true,
  });
  if (!yes) {
    const reason = await askReason({
      title: 'Carry on with pain?',
      body: 'Your clinician set this limit to protect you. What you write goes in your plan’s history.',
      label: 'Why carry on?',
      action: 'Carry on',
      cancel: 'Stop this exercise',
      danger: true,
    });
    if (reason !== null) {
      await noteInPlans(exercise, `${summary} Carried on.`, reason);
      return;
    }
  }
  await stop();
  if (plansStore.get() && snapshot(plansStore).length > 0) await noteInPlans(exercise, `${summary} Stopped.`, '');
}
