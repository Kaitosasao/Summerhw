import { useMemo } from 'react';
import { HeartChart } from '@/charts';
import { db } from '@/data/db';
import { Live, useLive } from '@/data/live';
import { workoutMinutes } from '@/domain/sessions';
import type { Workout } from '@/domain/types';
import { Card, Section, Stat, StatRow } from '@/ui';

/** Heart rate during a workout. Shows nothing without readings. */
export function WorkoutHeartCard({ workout }: { workout: Workout }) {
  const store = useMemo(() => new Live(async () => (await db.workoutHearts.get(workout.id)) ?? null), [workout.id]);
  const heart = useLive(store);
  if (!heart || heart.points.length < 2) return null;
  const sets = workout.entries.flatMap((e) => e.sets);
  const drops = sets.flatMap((s) => (s.heart && s.heart.after60 !== null ? [s.heart.peak - s.heart.after60] : []));
  const times = workout.source === 'app' ? sets.flatMap((s) => (s.completedAt === null ? [] : [s.completedAt - workout.startedAt])) : [];
  return (
    <Section title="Heart rate" hint="From the watch. Wrist sensors slip during lifting, so take it as a rough idea. It can’t tell how close to failure you were.">
      <Card>
        <StatRow>
          <Stat label="Average" value={heart.average} unit="bpm" />
          <Stat label="Highest" value={heart.max} unit="bpm" />
          {drops.length >= 3 && <Stat label="Drop after 1 min" value={Math.round(drops.reduce((a, b) => a + b, 0) / drops.length)} unit="bpm" />}
        </StatRow>
        <HeartChart points={heart.points} setTimes={times} minutes={workoutMinutes(workout)} />
      </Card>
    </Section>
  );
}
