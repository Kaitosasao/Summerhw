import { useMemo, useState } from 'react';
import { BarChart, BodyMap } from '@/charts';
import { useExercises, useGoals, usePlans, useSettings, useWorkouts } from '@/data/stores';
import { exercisesFor } from '@/domain/attention';
import { addDays, formatDay, startOfWeek } from '@/domain/dates';
import { GOAL_DEFAULTS } from '@/domain/defaults';
import { exerciseOr } from '@/domain/exercises';
import { weeklyTarget } from '@/domain/goals';
import { MUSCLE_NAMES } from '@/domain/muscles';
import { MUSCLES, type Muscle } from '@/domain/types';
import { formatNumber } from '@/domain/units';
import { volumeByMuscle, weeklyVolumes, workoutsBetween } from '@/domain/volume';
import { Button, Card, EmptyState, List, Row, Screen, Section, useToday } from '@/ui';
import { GoalSheet } from './GoalSheet';
import { targetText } from './parts';

const WEEKS = 12;

export function MuscleScreen({ muscle }: { muscle: string }) {
  if (!(MUSCLES as readonly string[]).includes(muscle)) {
    return (
      <Screen title="Muscle" back="/progress">
        <EmptyState title="There’s no such muscle" />
      </Screen>
    );
  }
  return <Loaded muscle={muscle as Muscle} />;
}

function Loaded({ muscle }: { muscle: Muscle }) {
  const workouts = useWorkouts();
  const exercises = useExercises();
  const goal = useGoals()[muscle];
  const plans = usePlans();
  const { weekStartsOn, volumeMinRpe } = useSettings();
  const today = useToday();
  const [editing, setEditing] = useState(false);
  const thisWeek = startOfWeek(today, weekStartsOn);
  const target = weeklyTarget(goal);
  const name = MUSCLE_NAMES[muscle];

  const weeks = useMemo(
    () => weeklyVolumes(workouts ?? [], exercises, volumeMinRpe, addDays(thisWeek, -7 * (WEEKS - 1)), thisWeek),
    [workouts, exercises, volumeMinRpe, thisWeek],
  );
  /** Where the sets of the last 4 weeks came from. */
  const sources = useMemo(() => {
    const recent = workoutsBetween(workouts ?? [], addDays(today, -27), today);
    return [...new Set(recent.flatMap((w) => w.exerciseIds))]
      .map((id) => {
        const only = recent.map((w) => ({ ...w, entries: w.entries.filter((e) => e.exerciseId === id) }));
        const v = volumeByMuscle(only, exercises, volumeMinRpe)[muscle];
        return { id, name: exerciseOr(exercises, id).name, sets: v.total, direct: v.direct > 0 };
      })
      .filter((s) => s.sets > 0)
      .sort((a, b) => b.sets - a.sets);
  }, [workouts, exercises, volumeMinRpe, muscle, today]);
  const used = new Set(sources.filter((s) => s.direct).map((s) => s.id));
  const more = exercisesFor(muscle, exercises, workouts ?? [], plans, 12).filter((e) => !used.has(e.id)).slice(0, 6);
  const sets = (v: number) => `${formatNumber(v, 1)} ${v === 1 ? 'set' : 'sets'}`;

  return (
    <Screen title={name} back="/progress">
      <Card>
        <p>
          <b>{GOAL_DEFAULTS[goal.type].label}.</b>{' '}
          {target === null ? 'Your clinician decides how much. The app only counts.' : `${targetText(target)} sets a week${goal.repMin && goal.repMax ? `, ${goal.repMin} to ${goal.repMax} reps` : ''}.`}
          {goal.bringUp && ' You marked it to bring up.'}
        </p>
        <Button onClick={() => setEditing(true)}>Change goal</Button>
      </Card>
      <Section title="Sets per week">
        <Card>
          <BarChart
            label={`Sets per week for ${name.toLowerCase()}, last ${WEEKS} weeks`}
            format={sets}
            axisFormat={(v) => String(v)}
            band={target ? { ...target, label: 'Your goal' } : undefined}
            bars={weeks.map((w, i) => ({
              key: w.week,
              label: formatDay(w.week, 'short'),
              title: `Week of ${formatDay(w.week, 'short')}`,
              value: w.volume[muscle].total,
              detail: `${formatNumber(w.volume[muscle].direct, 1)} trained directly`,
              unfinished: i === weeks.length - 1,
            }))}
          />
        </Card>
      </Section>
      <Section title="Where they came from" hint="Last 4 weeks. Exercises where it only helps count half.">
        {sources.length === 0 ? (
          <Card>No sets in the last 4 weeks.</Card>
        ) : (
          <List>
            {sources.map((s) => (
              <Row key={s.id} to={`/exercises/${s.id}`} title={s.name} detail={s.direct ? undefined : 'Helps out'} value={sets(s.sets)} noChevron />
            ))}
          </List>
        )}
      </Section>
      {more.length > 0 && (
        <Section title="More exercises for it">
          <List>
            {more.map((e) => (
              <Row key={e.id} to={`/exercises/${e.id}`} title={e.name} />
            ))}
          </List>
        </Section>
      )}
      <Card>
        <BodyMap fills={{ [muscle]: 'picked' }} label={`Where the ${name.toLowerCase()} are.`} />
      </Card>
      {editing && <GoalSheet goal={goal} onClose={() => setEditing(false)} />}
    </Screen>
  );
}
