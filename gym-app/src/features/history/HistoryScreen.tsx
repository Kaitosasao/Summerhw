import { ChevronLeft, ChevronRight, Dumbbell } from 'lucide-react';
import { useExercises, useSettings, useWorkouts } from '@/data/stores';
import { addDays, addMonths, daysBetween, firstDayOfMonth, formatDay, formatMonth, lastDayOfMonth, monthKey, startOfWeek, weekdayName, weekOrder } from '@/domain/dates';
import { exerciseOr } from '@/domain/exercises';
import { countDoneSets, workoutMinutes } from '@/domain/sessions';
import type { Workout } from '@/domain/types';
import { formatMinutes } from '@/domain/units';
import { Card, cx, EmptyState, IconButton, LinkButton, List, navigate, Row, Screen, Section, useQueryState, useToday } from '@/ui';
import styles from './History.module.css';

/** One month at a time: a calendar and the workouts in it. */
export function HistoryScreen() {
  const workouts = useWorkouts();
  const exercises = useExercises();
  const today = useToday();
  const { weekStartsOn } = useSettings();
  const now = monthKey(today);
  const [month, setMonth] = useQueryState('month', now);
  if (!workouts) return <Screen title="History">{null}</Screen>;
  if (workouts.length === 0) {
    return (
      <Screen title="History">
        <EmptyState
          icon={<Dumbbell size={32} aria-hidden />}
          title="No workouts yet"
          action={<LinkButton to="/settings/import">Bring in my Strong or Hevy history</LinkButton>}
        >
          Finished workouts show up here.
        </EmptyState>
      </Screen>
    );
  }
  const here = workouts.filter((w) => monthKey(w.day) === month);
  const oldest = monthKey(workouts.reduce((a, w) => (w.day < a ? w.day : a), today));
  const byDay = new Map<string, Workout[]>();
  for (const w of here) byDay.set(w.day, [...(byDay.get(w.day) ?? []), w]);
  const first = startOfWeek(firstDayOfMonth(month), weekStartsOn);
  const cells = Math.ceil((daysBetween(first, lastDayOfMonth(month)) + 1) / 7) * 7;

  return (
    <Screen title="History">
      <Card>
        <div className={styles.head}>
          <IconButton label="Earlier month" disabled={month <= oldest} onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft size={22} aria-hidden />
          </IconButton>
          <h2 aria-live="polite">{formatMonth(month)}</h2>
          <IconButton label="Later month" disabled={month >= now} onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight size={22} aria-hidden />
          </IconButton>
        </div>
        <div className={styles.calendar}>
          {weekOrder(weekStartsOn).map((d) => (
            <span key={d} className={styles.weekday} aria-hidden>
              {weekdayName(d, 'narrow')}
            </span>
          ))}
          {Array.from({ length: cells }, (_, i) => {
            const day = addDays(first, i);
            const number = Number(day.slice(8));
            const done = byDay.get(day);
            if (monthKey(day) !== month) return <span key={day} />;
            return done ? (
              <button
                key={day}
                type="button"
                className={cx(styles.day, styles.trained, day === today && styles.today)}
                aria-label={`${formatDay(day)}, ${done.map((w) => w.name).join(', ')}`}
                onClick={() => navigate(`/history/${(done[0] as Workout).id}`)}
              >
                {number}
              </button>
            ) : (
              <span key={day} className={cx(styles.day, day === today && styles.today)}>
                {number}
              </span>
            );
          })}
        </div>
      </Card>
      {here.length > 0 ? (
        <Section title={`${here.length} ${here.length === 1 ? 'workout' : 'workouts'}`}>
          <List>
            {here.map((w) => (
              <Row
                key={w.id}
                to={`/history/${w.id}`}
                title={w.name}
                detail={
                  <>
                    {formatDay(w.day)} · {formatMinutes(workoutMinutes(w))} · {countDoneSets(w)} {countDoneSets(w) === 1 ? 'set' : 'sets'}
                    <br />
                    {w.entries.map((e) => exerciseOr(exercises, e.exerciseId).name.replace(/ \(.*\)$/, '')).join(', ')}
                  </>
                }
              />
            ))}
          </List>
        </Section>
      ) : (
        <EmptyState title="Nothing logged this month" />
      )}
    </Screen>
  );
}
