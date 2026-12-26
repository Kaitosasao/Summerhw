import { CircleCheck, Flame } from 'lucide-react';
import { useMemo } from 'react';
import { BodyMap, type MuscleFill } from '@/charts';
import { navigate } from '@/app/router';
import { blankRoutine, saveRoutine } from '@/data/routines';
import { useExercises, usePlans, useRoutines, useSettings, useWorkouts } from '@/data/stores';
import { updateWorkout } from '@/data/workouts';
import { formatDay } from '@/domain/dates';
import { describeSet } from '@/domain/describe';
import { exerciseOr } from '@/domain/exercises';
import { MUSCLE_NAMES } from '@/domain/muscles';
import { RECORD_NAMES, recordsInSession } from '@/domain/records';
import { NO_RULES, rulesForExercise } from '@/domain/rehab';
import { countDoneSets, sessionsFor, workoutMinutes, workoutVolumeLoad } from '@/domain/sessions';
import { MUSCLES, type Id, type Workout } from '@/domain/types';
import { formatLoad, formatMinutes } from '@/domain/units';
import { volumeByMuscle } from '@/domain/volume';
import { differsFromRoutine, itemsFromWorkout } from '@/domain/workoutOps';
import {
  attempt,
  Button,
  Card,
  EmptyState,
  List,
  LinkButton,
  Notice,
  Row,
  ScaleField,
  Screen,
  Section,
  Stat,
  StatRow,
  toast,
} from '@/ui';
import styles from './Summary.module.css';

/** What a finished workout added up to. */
export function SummaryScreen({ id }: { id: Id }) {
  const workouts = useWorkouts();
  const workout = workouts?.find((w) => w.id === id);
  if (!workout || !workouts) {
    return (
      <Screen title="Workout done" back="/">
        {workouts && <EmptyState title="This workout doesn’t exist any more" />}
      </Screen>
    );
  }
  return <Summary workout={workout} workouts={workouts} />;
}

function Summary({ workout, workouts }: { workout: Workout; workouts: Workout[] }) {
  const { units, volumeMinRpe } = useSettings();
  const exercises = useExercises();
  const plans = usePlans();
  const routines = useRoutines();
  const routine = routines.find((r) => r.id === workout.routineId) ?? null;

  const records = useMemo(
    () =>
      workout.entries.flatMap((entry) => {
        const exercise = exerciseOr(exercises, entry.exerciseId);
        const past = sessionsFor(exercise.id, workouts, { excludeWorkoutId: workout.id, before: workout.startedAt });
        // Several records on one lift are one achievement: show the last, best set.
        const [setId, kinds] = [...recordsInSession(entry.sets, past, exercise.metric)].pop() ?? [];
        const set = entry.sets.find((s) => s.id === setId);
        if (!set || !kinds) return [];
        return [
          {
            id: entry.id,
            to: `/exercises/${exercise.id}`,
            name: exercise.name,
            kinds: kinds.map((k) => RECORD_NAMES[k]).join(', '),
            value: describeSet(set, exercise.metric, units),
          },
        ];
      }),
    [workout, workouts, exercises, units],
  );
  const muscles = useMemo(() => {
    const volume = volumeByMuscle([workout], exercises, volumeMinRpe);
    return MUSCLES.map((m) => ({ muscle: m, sets: volume[m].total, direct: volume[m].direct }))
      .filter((v) => v.sets > 0)
      .sort((a, b) => b.sets - a.sets);
  }, [workout, exercises, volumeMinRpe]);
  const fills = Object.fromEntries(
    muscles.map((m): [string, MuscleFill] => [m.muscle, m.direct > 0 ? 'direct' : 'helper']),
  );
  const load = workoutVolumeLoad(workout);
  const rehab = workout.entries.some((e) => rulesForExercise(exerciseOr(exercises, e.exerciseId), plans) !== NO_RULES);

  const save = async () => {
    const saved = await attempt('Couldn’t save the routine.', () =>
      routine
        ? saveRoutine({ ...routine, items: itemsFromWorkout(workout, routine), updatedAt: Date.now() })
        : saveRoutine(blankRoutine(workout.name, itemsFromWorkout(workout))),
    );
    if (!saved) return;
    if (!routine) await attempt('Couldn’t save that.', () => updateWorkout(workout.id, (w) => ({ ...w, routineId: saved.id })));
    toast(routine ? 'Routine updated.' : 'Routine saved.');
  };

  return (
    <Screen
      title={workout.name}
      heading={<h1 className={styles.barTitle}>{formatDay(workout.day, 'weekday')}</h1>}
      footer={
        <Button variant="primary" size="l" full onClick={() => navigate('/', { replace: true })}>
          Done
        </Button>
      }
    >
      <div className={styles.hero}>
        <CircleCheck size={40} strokeWidth={2} aria-hidden />
        <p className="display">{workout.name}</p>
      </div>
      <Card>
        <StatRow>
          <Stat label="Time" value={formatMinutes(workoutMinutes(workout))} />
          <Stat label="Sets" value={countDoneSets(workout)} />
          {load > 0 && <Stat label="Lifted" value={formatLoad(load, units)} />}
        </StatRow>
      </Card>

      {rehab && (
        <Section title="How does it feel now?">
          <Card>
            <ScaleField
              label="Pain after the session"
              value={workout.painAfter}
              low="None"
              high="Worst"
              onChange={(painAfter) =>
                void attempt('Couldn’t save that.', () => updateWorkout(workout.id, (w) => ({ ...w, painAfter })))
              }
            />
          </Card>
          {workout.painAfter !== null && <PainAfter workout={workout} />}
        </Section>
      )}

      {records.length > 0 && (
        <Section title={records.length === 1 ? 'New record' : `${records.length} new records`}>
          <List>
            {records.map((r) => (
              <Row key={r.id} to={r.to} icon={<Flame size={20} />} title={r.name} detail={r.kinds} value={r.value} />
            ))}
          </List>
        </Section>
      )}

      {muscles.length > 0 && (
        <Section title="What you trained">
          <Card>
            <BodyMap fills={fills} label={`Trained: ${muscles.map((m) => MUSCLE_NAMES[m.muscle].toLowerCase()).join(', ')}.`} />
            <p className={styles.muscles}>
              {muscles
                .slice(0, 6)
                .map((m) => `${MUSCLE_NAMES[m.muscle]} ${Math.round(m.sets * 10) / 10}`)
                .join(' · ')}{' '}
              sets
            </p>
          </Card>
        </Section>
      )}

      {!routine ? (
        <Notice
          title="Do this again some time?"
          action={
            <Button size="s" onClick={() => void save()}>
              Save as routine
            </Button>
          }
        >
          Keep these exercises and sets as a routine.
        </Notice>
      ) : (
        differsFromRoutine(workout, routine) && (
          <Notice
            title={`Update ${routine.name}?`}
            action={
              <Button size="s" onClick={() => void save()}>
                Update routine
              </Button>
            }
          >
            Today’s exercises or number of sets were different from the routine.
          </Notice>
        )
      )}
      <LinkButton to={`/history/${workout.id}`} variant="quiet" full>
        See every set
      </LinkButton>
    </Screen>
  );
}

function PainAfter({ workout }: { workout: Workout }) {
  const exercises = useExercises();
  const plans = usePlans();
  const stops = workout.entries
    .map((e) => rulesForExercise(exerciseOr(exercises, e.exerciseId), plans).painStop)
    .filter((p): p is number => p !== null);
  if (stops.length === 0 || (workout.painAfter as number) < Math.min(...stops)) return null;
  return (
    <Notice tone="stop" title="That’s at or over your stop level">
      Skip these exercises until it settles. Contact your clinician if the pain persists.
    </Notice>
  );
}
