import { useMemo } from 'react';
import { useExercises, useGoalRecords, useMeasurements, usePlans, useSettings, useWorkouts } from '@/data/stores';
import { monthReport, monthsWithWorkouts, type ExerciseChange } from '@/domain/report';
import { formatLoad, formatMinutes, formatNumber } from '@/domain/units';
import { Card, List, Row, Screen, Section, Select, Stat, StatRow, useQueryState, useToday } from '@/ui';
import { MuscleLine } from './parts';

const times = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`;

export function ReportScreen() {
  const workouts = useWorkouts();
  const exercises = useExercises();
  const goals = useGoalRecords();
  const measurements = useMeasurements();
  const plans = usePlans();
  const { units, volumeMinRpe } = useSettings();
  const today = useToday();
  const [month, setMonth] = useQueryState('month', today.slice(0, 7));
  const months = useMemo(() => monthsWithWorkouts(workouts ?? [], today), [workouts, today]);
  const report = useMemo(
    () =>
      workouts && measurements && /^\d{4}-\d{2}$/.test(month)
        ? monthReport({ month, today, workouts, exercises, goals, measurements, plans, minRpe: volumeMinRpe, units })
        : null,
    [month, today, workouts, exercises, goals, measurements, plans, volumeMinRpe, units],
  );
  if (!report) return <Screen title="Monthly report" back="/progress"><span /></Screen>;

  const { totals, before } = report;
  const than = report.partial ? 'by this day last month' : 'the month before';
  const rows = (list: ExerciseChange[]) => (
    <List>
      {list.map((c) => (
        <Row
          key={c.exerciseId}
          to={`/exercises/${c.exerciseId}`}
          title={c.name}
          detail={`${c.from} before, ${c.to} now · ${times(c.sessions)}`}
          value={`${c.percent > 0 ? '+' : c.percent < 0 ? '−' : ''}${formatNumber(Math.abs(c.percent), 1)}%`}
          noChevron
        />
      ))}
    </List>
  );
  const trained = report.muscles.filter((m) => m.perWeek > 0 || (m.target?.min ?? 0) > 0);

  return (
    <Screen title="Monthly report" back="/progress">
      <Select label="Month" hideLabel value={month} onChange={setMonth} options={months} />
      <Card>
        <StatRow>
          <Stat label="Workouts" value={totals.workouts} note={`${before.workouts} ${than}`} />
          <Stat label="Time" value={formatMinutes(totals.minutes)} note={`${formatMinutes(before.minutes)} ${than}`} />
        </StatRow>
        <StatRow>
          <Stat label="Sets" value={totals.sets} note={`${before.sets} ${than}`} />
          <Stat label="Lifted" value={formatLoad(totals.loadKg, units)} note={`${formatLoad(before.loadKg, units)} ${than}`} />
        </StatRow>
      </Card>
      {totals.workouts === 0 ? (
        <Card>No workouts this month.</Card>
      ) : (
        <>
          {report.suggestions.length > 0 && (
            <Section title="Worth trying">
              <List>
                {report.suggestions.map((s) => (
                  <Row key={s.text} to={s.to} title={s.text} detail={s.source} />
                ))}
              </List>
            </Section>
          )}
          {report.improved.length > 0 && <Section title="Got stronger" hint="Best of this month against the two months before. Weights are estimated maxes.">{rows(report.improved)}</Section>}
          {report.held.length > 0 && <Section title="Stayed the same" hint="At least 3 sessions, and no clear change.">{rows(report.held)}</Section>}
          {report.dropped.length > 0 && <Section title="Went down" hint="A lighter week or a break shows up here too.">{rows(report.dropped)}</Section>}
          {report.improved.length + report.held.length + report.dropped.length === 0 && (
            <Card>There’s not enough earlier training yet to say what got stronger. That comes once you repeat exercises for a few weeks.</Card>
          )}
          <Section title="Sets a week, on average">
            <Card>
              {trained.map((m) => (
                <MuscleLine key={m.muscle} muscle={m.muscle} sets={m.perWeek} target={m.target} />
              ))}
            </Card>
          </Section>
        </>
      )}
    </Screen>
  );
}
