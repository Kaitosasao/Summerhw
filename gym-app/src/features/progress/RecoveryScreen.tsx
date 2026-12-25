import { useMemo, useState } from 'react';
import { BarChart, LineChart } from '@/charts';
import { useHealthDays, useSettings, useWorkouts } from '@/data/stores';
import { addDays, formatDay, startOfWeek } from '@/domain/dates';
import { averageRpe, effortText } from '@/domain/effort';
import { average, HEALTH_METRICS, valuesBetween, type HealthMetric } from '@/domain/readiness';
import { isDone } from '@/domain/sessions';
import { formatNumber } from '@/domain/units';
import { workoutsBetween } from '@/domain/volume';
import { Card, EmptyState, LinkButton, Notice, Screen, Section, Segmented, useToday } from '@/ui';

const WEEKS = 12;
const METRICS: { value: HealthMetric; label: string }[] = [
  { value: 'hrvMs', label: 'HRV' },
  { value: 'restingHr', label: 'Resting HR' },
  { value: 'sleepMin', label: 'Sleep' },
];

export function RecoveryScreen() {
  const days = useHealthDays();
  const workouts = useWorkouts();
  const { weekStartsOn, effortScale } = useSettings();
  const today = useToday();
  const [metric, setMetric] = useState<HealthMetric>('hrvMs');
  const first = addDays(startOfWeek(today, weekStartsOn), -7 * (WEEKS - 1));

  const weeks = useMemo(
    () =>
      Array.from({ length: WEEKS }, (_, i) => {
        const week = addDays(first, i * 7);
        const end = addDays(week, 6);
        const sets = workoutsBetween(workouts ?? [], week, end)
          .flatMap((w) => w.entries.flatMap((e) => e.sets))
          .filter((s) => isDone(s) && s.kind !== 'warmup');
        return { week, sets: sets.length, rpe: averageRpe(sets), value: average(valuesBetween(days ?? [], metric, week, end)) };
      }),
    [first, workouts, days, metric],
  );
  if (!days || !workouts) return <Screen title="Training and recovery" back="/progress"><span /></Screen>;
  if (days.length === 0) {
    return (
      <Screen title="Training and recovery" back="/progress">
        <EmptyState title="No health data yet" action={<LinkButton to="/health" variant="primary">Connect Fitbit data</LinkButton>}>
          Once your sleep, HRV and resting heart rate are here, you can see them next to how much you trained.
        </EmptyState>
      </Screen>
    );
  }
  const info = HEALTH_METRICS[metric];
  return (
    <Screen title="Training and recovery" back="/progress">
      <Notice title="Two things moving together isn’t proof">
        A bad week can come from stress, travel, a cold or alcohol just as well as from training. Use this to notice things, not to prove them.
      </Notice>
      <Section title="Your recovery" hint="Average per week.">
        <Card>
          <Segmented label="What to show" value={metric} onChange={setMetric} options={METRICS} />
          {weeks.some((w) => w.value !== null) ? (
            <LineChart
              label={`${info.name}, average per week`}
              from={first}
              to={addDays(first, 7 * (WEEKS - 1))}
              format={info.format}
              axisFormat={metric === 'sleepMin' ? (v) => `${Math.round((v / 60) * 10) / 10} h` : (v) => formatNumber(v, 1)}
              series={[{ name: info.name, points: weeks.flatMap((w) => (w.value === null ? [] : [{ day: w.week, value: w.value }])) }]}
            />
          ) : (
            <p>No {info.name === 'HRV' ? 'HRV' : info.name.toLowerCase()} in the last {WEEKS} weeks.</p>
          )}
        </Card>
      </Section>
      <Section title="Your training" hint="Sets per week without warm-ups. Tap a bar for the average effort.">
        <Card>
          <BarChart
            label="Sets per week"
            format={(v) => `${v} sets`}
            axisFormat={(v) => String(v)}
            bars={weeks.map((w, i) => ({
              key: w.week,
              label: formatDay(w.week, 'short'),
              title: `Week of ${formatDay(w.week, 'short')}`,
              value: w.sets,
              detail: w.rpe === null ? undefined : `Average ${effortText(w.rpe, effortScale)}`,
              unfinished: i === WEEKS - 1,
            }))}
          />
        </Card>
      </Section>
    </Screen>
  );
}
