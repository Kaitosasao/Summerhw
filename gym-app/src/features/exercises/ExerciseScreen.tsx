import { Pencil, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BodyMap, LineChart, type LinePoint, type MuscleFill } from '@/charts';
import { updateExercisePrefs } from '@/data/exercises';
import { useExercises, usePlans, useSettings, useWorkouts } from '@/data/stores';
import { addDays, formatDay } from '@/domain/dates';
import { describeSet, describeSets, SIDE_NAMES } from '@/domain/describe';
import { averageRpe, effortText } from '@/domain/effort';
import { directMuscles, helperMuscles, MUSCLE_NAMES } from '@/domain/muscles';
import { personalBests, type BestSet } from '@/domain/records';
import { rulesForExercise } from '@/domain/rehab';
import { sessionsFor, sessionsForSide, volumeLoad } from '@/domain/sessions';
import { bestOneRepMax } from '@/domain/strength';
import type { Exercise, ExerciseSession, Id, Units } from '@/domain/types';
import { formatClock, formatDistance, formatLoad, formatNumber, formatWeight, kgToDisplay, weightUnit } from '@/domain/units';
import { attempt, Button, Card, EmptyState, IconButton, IconLink, List, Notice, Row, Screen, Section, Segmented, Select, Stat, StatRow, useToday } from '@/ui';
import { EQUIPMENT_NAMES } from './names';

const NONE: ExerciseSession[] = [];

export function ExerciseScreen({ id }: { id: Id }) {
  const exercise = useExercises().get(id);
  const workouts = useWorkouts();
  const plans = usePlans();
  const { units, effortScale } = useSettings();
  const sessions = useMemo(() => (workouts ? sessionsFor(id, workouts) : NONE), [id, workouts]);
  const bests = useMemo(() => personalBests(sessions), [sessions]);
  const [shown, setShown] = useState(8);
  if (!exercise) {
    return (
      <Screen title="Exercise" back="/exercises">
        <EmptyState title="This exercise doesn’t exist any more" />
      </Screen>
    );
  }
  const rules = rulesForExercise(exercise, plans);
  const direct = directMuscles(exercise.muscles);
  const helpers = helperMuscles(exercise.muscles);
  const fills = Object.fromEntries([
    ...helpers.map((m): [string, MuscleFill] => [m, 'helper']),
    ...direct.map((m): [string, MuscleFill] => [m, 'direct']),
  ]);
  const names = (list: typeof direct) => list.map((m) => MUSCLE_NAMES[m].toLowerCase()).join(', ');

  return (
    <Screen
      title={exercise.name}
      back="/exercises"
      actions={
        <>
          <IconButton
            label="Favourite"
            aria-pressed={exercise.favorite}
            onClick={() => void attempt('Couldn’t save that.', () => updateExercisePrefs(id, { favorite: !exercise.favorite }))}
          >
            <Star size={21} fill={exercise.favorite ? 'currentColor' : 'none'} aria-hidden />
          </IconButton>
          <IconLink label="Edit exercise" to={`/exercises/${id}/edit`}>
            <Pencil size={20} aria-hidden />
          </IconLink>
        </>
      }
    >
      {rules.blocked !== null && (
        <Notice tone="stop" title="Your rehab plan blocks this">
          {rules.blocked}
        </Notice>
      )}
      {rules.cautions.map((c) => (
        <Notice key={c} tone="caution">
          {c}
        </Notice>
      ))}
      {exercise.note && <Notice title="Your note">{exercise.note}</Notice>}

      {sessions.length > 0 && <Bests exercise={exercise} bests={bests} units={units} />}
      {sessions.length > 0 && <Trend exercise={exercise} sessions={sessions} units={units} />}

      <Section title="How to do it">
        <Card>
          <p>{exercise.cue || 'No description yet. Add your own with the pencil.'}</p>
          <BodyMap
            fills={fills}
            label={`Trains ${names(direct) || 'no muscles set'}${helpers.length > 0 ? `. Helped by ${names(helpers)}` : ''}.`}
          />
          <p>
            {EQUIPMENT_NAMES[exercise.equipment]}. Trains {names(direct) || 'nothing set'}
            {helpers.length > 0 && `, with help from ${names(helpers)}`}.
          </p>
        </Card>
      </Section>

      {bests.byReps.length > 1 && exercise.metric === 'weightReps' && (
        <Section title="Best weight per rep count">
          <List>
            {bests.byReps.slice(0, 12).map(({ reps, best }) => (
              <Row
                key={reps}
                to={`/history/${best.workoutId}`}
                title={`${reps} ${reps === 1 ? 'rep' : 'reps'}`}
                detail={formatDay(best.day, 'numeric')}
                value={formatWeight(best.value, units, true)}
                noChevron
              />
            ))}
          </List>
        </Section>
      )}

      <Section title="History">
        {sessions.length === 0 ? (
          <Card>You haven’t done this one yet.</Card>
        ) : (
          <>
            <List>
              {sessions.slice(0, shown).map((s) => {
                const rpe = averageRpe(s.sets.filter((x) => x.kind !== 'warmup'));
                return (
                  <Row
                    key={s.workoutId}
                    to={`/history/${s.workoutId}`}
                    title={describeSets(s.sets, exercise.metric, units) || 'Warm-ups only'}
                    detail={[
                      formatDay(s.day, 'numeric'),
                      rpe === null ? '' : `average ${effortText(rpe, effortScale)}`,
                      s.note,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                );
              })}
            </List>
            {sessions.length > shown && (
              <Button full onClick={() => setShown(shown + 20)}>
                Show more
              </Button>
            )}
          </>
        )}
      </Section>
    </Screen>
  );
}

function Bests({ exercise, bests, units }: { exercise: Exercise; bests: ReturnType<typeof personalBests>; units: Units }) {
  const on = (b: BestSet) => formatDay(b.day, 'numeric');
  return (
    <Card>
      <StatRow>
        {exercise.metric === 'weightReps' && bests.weight && (
          <Stat label="Heaviest" value={formatWeight(bests.weight.value, units)} unit={weightUnit(units)} note={on(bests.weight)} />
        )}
        {exercise.metric === 'weightReps' && bests.oneRepMax && (
          <Stat
            label="Estimated max"
            value={formatNumber(kgToDisplay(bests.oneRepMax.value, units), 1)}
            unit={weightUnit(units)}
            note={`from ${describeSet(bests.oneRepMax.set, exercise.metric, units)}`}
          />
        )}
        {exercise.metric === 'reps' && bests.reps && <Stat label="Most reps" value={bests.reps.value} note={on(bests.reps)} />}
        {exercise.metric === 'reps' && bests.weight && (
          <Stat label="Most extra weight" value={formatWeight(bests.weight.value, units)} unit={weightUnit(units)} note={on(bests.weight)} />
        )}
        {(exercise.metric === 'time' || exercise.metric === 'cardio') && bests.time && (
          <Stat label="Longest" value={formatClock(bests.time.value)} note={on(bests.time)} />
        )}
        {exercise.metric === 'cardio' && bests.distance && (
          <Stat label="Furthest" value={formatDistance(bests.distance.value, units)} note={on(bests.distance)} />
        )}
      </StatRow>
    </Card>
  );
}

type Measure = 'max' | 'weight' | 'load' | 'reps' | 'time' | 'distance';

const MEASURES: Record<Exercise['metric'], Measure[]> = {
  weightReps: ['max', 'weight', 'load'],
  reps: ['reps', 'weight'],
  time: ['time'],
  cardio: ['time', 'distance'],
};
const MEASURE_NAMES: Record<Measure, string> = {
  max: 'Est. max',
  weight: 'Weight',
  load: 'Total lifted',
  reps: 'Reps',
  time: 'Time',
  distance: 'Distance',
};
const RANGES = [
  { value: '90', label: 'Last 3 months' },
  { value: '365', label: 'Last year' },
  { value: 'all', label: 'All time' },
];

function valueOf(measure: Measure, s: ExerciseSession): number | null {
  const work = s.sets.filter((x) => x.kind !== 'warmup');
  const most = (pick: (x: (typeof work)[number]) => number | null) => {
    const v = work.map(pick).filter((n): n is number => n !== null && n > 0);
    return v.length > 0 ? Math.max(...v) : null;
  };
  switch (measure) {
    case 'max':
      return bestOneRepMax(work)?.value ?? null;
    case 'load':
      return volumeLoad(work) || null;
    case 'weight':
      return most((x) => x.weightKg);
    case 'reps':
      return most((x) => x.reps);
    case 'time':
      return most((x) => x.seconds);
    case 'distance':
      return most((x) => x.meters);
  }
}

function Trend({ exercise, sessions, units }: { exercise: Exercise; sessions: ExerciseSession[]; units: Units }) {
  const today = useToday();
  const measures = MEASURES[exercise.metric].filter((m) => sessions.some((s) => valueOf(m, s) !== null));
  const [chosen, setMeasure] = useState<Measure>(measures[0] ?? 'weight');
  const [range, setRange] = useState('365');
  const measure = measures.includes(chosen) ? chosen : measures[0];
  if (!measure) return null;
  const from = range === 'all' ? '' : addDays(today, -Number(range));
  const split = sessions.some((s) => s.sets.some((x) => x.side !== null));
  const points = (list: readonly ExerciseSession[]): LinePoint[] =>
    list
      .filter((s) => s.day >= from)
      .flatMap((s) => {
        const value = valueOf(measure, s);
        return value === null ? [] : [{ day: s.day, value, detail: describeSets(s.sets, exercise.metric, units) }];
      })
      .reverse();
  const series = split
    ? (['left', 'right'] as const).map((side, i) => ({
        name: SIDE_NAMES[side],
        slot: (i + 1) as 1 | 2,
        points: points(sessionsForSide(sessions, side)),
      }))
    : [{ name: MEASURE_NAMES[measure], points: points(sessions) }];
  const format = (v: number) =>
    measure === 'load'
      ? formatLoad(v, units)
      : measure === 'max'
        ? `${formatNumber(kgToDisplay(v, units), 1)} ${weightUnit(units)}`
        : measure === 'weight'
        ? formatWeight(v, units, true)
        : measure === 'time'
          ? formatClock(v)
          : measure === 'distance'
            ? formatDistance(v, units)
            : `${v} reps`;
  const axis = (v: number) => (measure === 'time' ? formatClock(v) : format(v).replace(/ .*$/, ''));

  return (
    <Section title="Progress">
      <Card>
        {measures.length > 1 && (
          <Segmented
            label="What to show"
            value={measure}
            onChange={setMeasure}
            options={measures.map((m) => ({ value: m, label: MEASURE_NAMES[m] }))}
          />
        )}
        {series.some((s) => s.points.length > 0) ? (
          <LineChart label={`${MEASURE_NAMES[measure]}, ${exercise.name}`} series={series} format={format} axisFormat={axis} />
        ) : (
          <p>Nothing logged in this period.</p>
        )}
        <Select label="Period" hideLabel value={range} onChange={setRange} options={RANGES} />
        {measure === 'max' && <p>Worked out from sets of up to 10 reps (Epley formula). It’s a guide, not a test.</p>}
      </Card>
    </Section>
  );
}
