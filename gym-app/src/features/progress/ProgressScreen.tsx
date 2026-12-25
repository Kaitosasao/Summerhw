import { ChevronLeft, ChevronRight, FileText, HeartPulse, Target } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarChart, BodyMap, Sparkline, type MuscleFill } from '@/charts';
import { useExercises, useGoals, useMeasurements, usePlans, useSettings, useWorkouts } from '@/data/stores';
import { exercisesFor, listMuscles, musclesToWorkOn } from '@/domain/attention';
import { addDays, formatDay, startOfWeek } from '@/domain/dates';
import { weeklyTarget } from '@/domain/goals';
import { MUSCLE_NAMES, musclesIn, REGION_NAMES, REGIONS } from '@/domain/muscles';
import { sessionsFor } from '@/domain/sessions';
import { weekStreak, workoutsPerWeek } from '@/domain/stats';
import { oneRepMaxSeries } from '@/domain/strength';
import { MUSCLES, type Exercise, type Workout } from '@/domain/types';
import { formatNumber, kgToDisplay, weightUnit } from '@/domain/units';
import { volumeByMuscle, volumeStatus, workoutsBetween } from '@/domain/volume';
import { Button, Card, EmptyState, IconButton, Link, LinkButton, List, Row, Screen, Section, SectionLink, useToday } from '@/ui';
import { MuscleLine } from './parts';
import styles from './Progress.module.css';

export function ProgressScreen() {
  const workouts = useWorkouts();
  const exercises = useExercises();
  const goals = useGoals();
  const plans = usePlans();
  const measurements = useMeasurements();
  const settings = useSettings();
  const today = useToday();
  const [weeksBack, setWeeksBack] = useState(0);
  const [all, setAll] = useState(false);

  const week = addDays(startOfWeek(today, settings.weekStartsOn), -7 * weeksBack);
  const volume = useMemo(
    () => volumeByMuscle(workoutsBetween(workouts ?? [], week, addDays(week, 6)), exercises, settings.volumeMinRpe),
    [workouts, week, exercises, settings.volumeMinRpe],
  );
  const attention = useMemo(
    () => musclesToWorkOn({ goals, workouts: workouts ?? [], exercises, measurements: measurements ?? [], minRpe: settings.volumeMinRpe, today }),
    [goals, workouts, exercises, measurements, settings.volumeMinRpe, today],
  );
  if (!workouts) return <Screen title="Progress"><span /></Screen>;
  if (workouts.length === 0) {
    return (
      <Screen title="Progress">
        <EmptyState title="Your charts start here" action={<LinkButton to="/settings/import">Import from Strong or Hevy</LinkButton>}>
          After your first workout you’ll see your sets per muscle, your strength and what to work on.
        </EmptyState>
        <List>
          <Row to="/progress/goals" icon={<Target size={20} />} title="Goals per muscle" />
        </List>
      </Screen>
    );
  }

  const targets = Object.fromEntries(MUSCLES.map((m) => [m, weeklyTarget(goals[m])]));
  const fills: Partial<Record<(typeof MUSCLES)[number], MuscleFill>> = {};
  for (const m of MUSCLES) {
    const t = targets[m] ?? null;
    const sets = volume[m].total;
    // Nothing done and nothing asked: leave it plain.
    if (sets === 0 && (t === null || t.min === 0)) continue;
    fills[m] = volumeStatus(sets, t);
  }
  const on = (s: MuscleFill) => MUSCLES.filter((m) => fills[m] === s);
  const say = (s: MuscleFill, text: string) => (on(s).length > 0 ? `${text}: ${listMuscles(on(s))}. ` : '');
  const visible = (m: (typeof MUSCLES)[number]) => all || volume[m].total > 0 || (targets[m]?.min ?? 0) > 0;
  const perWeek = workoutsPerWeek(workouts, settings.weekStartsOn, 12, today);
  const streak = weekStreak(workouts.map((w) => w.day), settings.weekStartsOn, today);

  return (
    <Screen title="Progress">
      <Section title="Sets per muscle" action={<SectionLink to="/progress/goals">Goals</SectionLink>}>
        <Card>
          <div className={styles.line} style={{ alignItems: 'center' }}>
            <IconButton label="Week before" onClick={() => setWeeksBack(weeksBack + 1)}>
              <ChevronLeft size={20} aria-hidden />
            </IconButton>
            <span className={styles.name} aria-live="polite">
              {weeksBack === 0 ? 'This week' : weeksBack === 1 ? 'Last week' : `Week of ${formatDay(week, 'short')}`}
            </span>
            <IconButton label="Week after" disabled={weeksBack === 0} onClick={() => setWeeksBack(weeksBack - 1)}>
              <ChevronRight size={20} aria-hidden />
            </IconButton>
          </div>
          <BodyMap fills={fills} label={`${say('in', 'On target')}${say('under', 'Under target')}${say('over', 'Over target')}` || 'No sets this week.'} />
          {REGIONS.map((region) => {
            const shown = musclesIn(region).filter(visible);
            return (
              shown.length > 0 && (
                <div key={region}>
                  <h3 className={styles.region}>{REGION_NAMES[region]}</h3>
                  {shown.map((m) => (
                    <MuscleLine key={m} muscle={m} sets={volume[m].total} target={targets[m] ?? null} ongoing={weeksBack === 0} />
                  ))}
                </div>
              )
            );
          })}
          <Button size="s" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : 'Show all muscles'}
          </Button>
        </Card>
      </Section>

      <Section title="Work on next" hint="Looks at your goals, the last 7 days, the tape measure and what you marked to bring up.">
        <Card>
          {attention.length === 0 && <p>Everything you set a goal for is on target.</p>}
          {attention.slice(0, 3).map((a) => {
            const options = exercisesFor(a.muscle, exercises, workouts, plans, 2);
            return (
              <div key={a.muscle} className={styles.focus}>
                <Link to={`/progress/muscles/${a.muscle}`} className={styles.name}>
                  {MUSCLE_NAMES[a.muscle]}
                </Link>
                <span className={styles.quiet}>{a.reasons.join(' ')}</span>
                {options.length > 0 && <span>Try {options.map((e) => e.name).join(' or ')}.</span>}
              </div>
            );
          })}
        </Card>
      </Section>

      <Strength workouts={workouts} exercises={exercises} units={settings.units} />

      <Section title="Workouts per week">
        <Card>
          <p>{streak > 1 ? `${streak} weeks in a row with a workout.` : `${workouts.length} ${workouts.length === 1 ? 'workout' : 'workouts'} so far.`}</p>
          <BarChart
            label="Workouts per week, last 12 weeks"
            height={150}
            format={(v) => `${v} ${v === 1 ? 'workout' : 'workouts'}`}
            axisFormat={(v) => String(v)}
            bars={perWeek.map((w, i) => ({ key: w.week, label: formatDay(w.week, 'short'), title: `Week of ${formatDay(w.week, 'short')}`, value: w.count, unfinished: i === perWeek.length - 1 }))}
          />
        </Card>
      </Section>

      <List>
        <Row to="/progress/report" icon={<FileText size={20} />} title="Monthly report" detail="What improved, what didn’t, and what to try" />
        <Row to="/progress/recovery" icon={<HeartPulse size={20} />} title="Training and recovery" detail="Sets next to your sleep, HRV and resting heart rate" />
      </List>
    </Screen>
  );
}

/** The lifts done most in the last 3 months, with where their estimated max is going. */
function Strength({ workouts, exercises, units }: { workouts: readonly Workout[]; exercises: ReadonlyMap<string, Exercise>; units: 'metric' | 'imperial' }) {
  const today = useToday();
  const lifts = useMemo(() => {
    const recent = workouts.filter((w) => w.day >= addDays(today, -90));
    const counts = new Map<string, number>();
    for (const w of recent) for (const id of w.exerciseIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .flatMap(([id]) => {
        const e = exercises.get(id);
        const points = e?.metric === 'weightReps' ? oneRepMaxSeries(sessionsFor(id, recent)) : [];
        return e && points.length >= 2 ? [{ e, points }] : [];
      })
      .sort((a, b) => Number(b.e.compound) - Number(a.e.compound))
      .slice(0, 5);
  }, [workouts, exercises, today]);
  if (lifts.length === 0) return null;
  const unit = weightUnit(units);
  return (
    <Section title="Strength" action={<SectionLink to="/exercises">All exercises</SectionLink>} hint="Estimated max from your best sets, last 3 months.">
      <List>
        {lifts.map(({ e, points }) => {
          const values = points.map((p) => kgToDisplay(p.value, units));
          const change = (values.at(-1) as number) - (values[0] as number);
          const size = formatNumber(Math.abs(change), 1);
          const text = size === '0' ? 'Same as 3 months ago' : `${change > 0 ? 'Up' : 'Down'} ${size} ${unit}`;
          return (
            <Row
              key={e.id}
              to={`/exercises/${e.id}`}
              title={e.name}
              detail={text}
              value={`${formatNumber(values.at(-1) as number, 1)} ${unit}`}
              trailing={<Sparkline values={values} label={`${e.name}: ${text}`} />}
              noChevron
            />
          );
        })}
      </List>
    </Section>
  );
}
