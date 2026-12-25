import { Copy, Flame, Pencil, Repeat2, Trash2, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { blankRoutine, saveRoutine } from '@/data/routines';
import { useExercises, useSettings, useWorkouts } from '@/data/stores';
import { deleteWorkout, itemsToRepeat } from '@/data/workouts';
import { formatDay, formatTime } from '@/domain/dates';
import { describeSet, describeSets, SIDE_NAMES } from '@/domain/describe';
import { effortText } from '@/domain/effort';
import { exerciseOr } from '@/domain/exercises';
import { RECORD_NAMES, recordsInSession } from '@/domain/records';
import { countDoneSets, isDone, sessionsFor, workoutMinutes, workoutVolumeLoad } from '@/domain/sessions';
import type { Id, Workout } from '@/domain/types';
import { formatLoad, formatMinutes } from '@/domain/units';
import { itemsFromWorkout } from '@/domain/workoutOps';
import { WorkoutHeartCard } from '@/features/health/WorkoutHeartCard';
import { start } from '@/features/workout/start';
import { attempt, Button, Card, confirm, EmptyState, goBack, Link, LinkButton, Menu, navigate, Notice, Screen, Stat, StatRow, toast } from '@/ui';
import styles from './History.module.css';

export function WorkoutDetail({ id }: { id: Id }) {
  const workouts = useWorkouts();
  const workout = workouts?.find((w) => w.id === id);
  if (!workout || !workouts) {
    return (
      <Screen title="Workout" back="/history">
        {workouts && <EmptyState title="This workout doesn’t exist any more" />}
      </Screen>
    );
  }
  return <Detail workout={workout} workouts={workouts} />;
}

function Detail({ workout, workouts }: { workout: Workout; workouts: Workout[] }) {
  const { units, effortScale } = useSettings();
  const exercises = useExercises();
  const records = useMemo(
    () =>
      new Map(
        workout.entries.flatMap((entry) => {
          const exercise = exerciseOr(exercises, entry.exerciseId);
          const past = sessionsFor(exercise.id, workouts, { excludeWorkoutId: workout.id, before: workout.startedAt });
          return [...recordsInSession(entry.sets, past, exercise.metric)];
        }),
      ),
    [workout, workouts, exercises],
  );
  const load = workoutVolumeLoad(workout);

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${workout.name}?`, body: `From ${formatDay(workout.day, 'long')}.`, action: 'Delete workout', danger: true }))) return;
    const undo = await attempt('Couldn’t delete the workout.', () => deleteWorkout(workout.id));
    if (!undo) return;
    goBack('/history');
    toast('Workout deleted.', { action: { label: 'Undo', run: () => void attempt('Couldn’t bring it back.', undo) } });
  };
  const toRoutine = async () => {
    const saved = await attempt('Couldn’t save the routine.', () => saveRoutine(blankRoutine(workout.name, itemsFromWorkout(workout))));
    if (saved) navigate(`/routines/${saved.id}`);
  };
  const copy = async () => {
    const text = [
      `${workout.name}, ${formatDay(workout.day, 'long')}`,
      ...workout.entries.map((e) => {
        const x = exerciseOr(exercises, e.exerciseId);
        return `${x.name}: ${describeSets(e.sets.filter(isDone), x.metric, units)}`;
      }),
    ].join('\n');
    if (await attempt('Couldn’t copy it.', async () => (await navigator.clipboard.writeText(text), true))) toast('Copied. Paste it anywhere.');
  };

  return (
    <Screen
      title={workout.name}
      back="/history"
      actions={
        <Menu
          label="Workout options"
          title={workout.name}
          items={[
            { label: 'Edit', icon: <Pencil size={20} />, onSelect: () => navigate(`/history/${workout.id}/edit`) },
            { label: 'Save as routine', icon: <Repeat2 size={20} />, onSelect: () => void toRoutine() },
            { label: 'Copy as text', icon: <Copy size={20} />, onSelect: () => void copy() },
            { label: 'Delete', icon: <Trash2 size={20} />, danger: true, onSelect: () => void remove() },
          ]}
        />
      }
    >
      <p className={styles.when}>
        {formatDay(workout.day, 'long')}, {formatTime(workout.startedAt)}
        {workout.source !== 'app' && ` · from ${workout.source === 'hevy' ? 'Hevy' : workout.source === 'strong' ? 'Strong' : 'Fitbit'}`}
      </p>
      <Card>
        <StatRow>
          <Stat label="Time" value={formatMinutes(workoutMinutes(workout))} />
          <Stat label="Sets" value={countDoneSets(workout)} />
          {load > 0 && <Stat label="Lifted" value={formatLoad(load, units)} />}
        </StatRow>
      </Card>
      {workout.note && <Notice title="Note">{workout.note}</Notice>}
      {workout.painAfter !== null && <p className={styles.when}>Pain afterwards: {workout.painAfter} of 10</p>}
      <WorkoutHeartCard workout={workout} />
      {workout.entries.map((entry) => {
        const exercise = exerciseOr(exercises, entry.exerciseId);
        let n = 0;
        return (
          <Card key={entry.id}>
            <h2>
              <Link to={`/exercises/${exercise.id}`} className={styles.name}>
                {exercise.name}
              </Link>
            </h2>
            {entry.note && <p className={styles.when}>{entry.note}</p>}
            <ol className={styles.sets}>
              {entry.sets.filter(isDone).map((set) => {
                if (set.kind === 'working') n += 1;
                const best = records.get(set.id)?.[0];
                const extra = [
                  set.side ? SIDE_NAMES[set.side] : '',
                  set.rpe === null ? '' : effortText(set.rpe, effortScale),
                  set.pain === null ? '' : `Pain ${set.pain}`,
                  set.heart ? `${set.heart.peak} bpm` : '',
                  set.note,
                ].filter(Boolean);
                return (
                  <li key={set.id}>
                    <span className={styles.number}>{set.kind === 'warmup' ? 'W' : set.kind === 'drop' ? 'D' : n}</span>
                    <span className="num">{describeSet(set, exercise.metric, units)}</span>
                    <span className={styles.extra}>{extra.join(' · ')}</span>
                    {best && (
                      <span className={styles.record}>
                        <Flame size={14} aria-hidden /> {RECORD_NAMES[best]}
                      </span>
                    )}
                    {set.limitWarnings.map((w) => (
                      <span key={w} className={styles.warning}>
                        <TriangleAlert size={14} aria-hidden /> {w}
                      </span>
                    ))}
                  </li>
                );
              })}
            </ol>
          </Card>
        );
      })}
      <Button
        variant="primary"
        size="l"
        full
        icon={<Repeat2 size={20} aria-hidden />}
        onClick={() => void start(workout.routineId ? { routineId: workout.routineId, items: itemsToRepeat(workout) } : { items: itemsToRepeat(workout), name: workout.name })}
      >
        Do this again
      </Button>
      <LinkButton to={`/history/${workout.id}/edit`} full icon={<Pencil size={18} aria-hidden />}>
        Edit workout
      </LinkButton>
    </Screen>
  );
}
