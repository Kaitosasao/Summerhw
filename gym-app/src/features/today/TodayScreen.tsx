import { ChevronDown, ClipboardList, Dumbbell, HardDriveDownload, Play, Plus, Settings2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useActiveWorkout, useExercises, useGoals, useMeasurements, useRoutines, useSettings, useWorkouts } from '@/data/stores';
import { exercisesFor, musclesToWorkOn } from '@/domain/attention';
import { dayKey, daysBetween, formatDay, relativeDay, startOfWeek, weekdayOf } from '@/domain/dates';
import { describeTarget } from '@/domain/describe';
import { exerciseOr } from '@/domain/exercises';
import { MUSCLE_NAMES } from '@/domain/muscles';
import { nextRoutine, plannedDaysPerWeek, weekStreak } from '@/domain/stats';
import type { Routine, Workout } from '@/domain/types';
import { usePlans } from '@/data/stores';
import { ReadinessCard } from '@/features/health/ReadinessCard';
import { RehabToday } from '@/features/rehab/RehabToday';
import { start } from '@/features/workout/start';
import {
  Button,
  Card,
  IconLink,
  LinkButton,
  List,
  MenuSheet,
  Notice,
  Row,
  Screen,
  Section,
  SectionLink,
  useToday,
  WeekBarbell,
} from '@/ui';
import styles from './Today.module.css';

const NONE: Workout[] = [];
/** After this many workouts without a backup, or days since the last one, say so. */
const BACKUP_WORKOUTS = 5;
const BACKUP_DAYS = 30;

export function TodayScreen() {
  const today = useToday();
  const settings = useSettings();
  const routines = useRoutines();
  const active = useActiveWorkout();
  const loaded = useWorkouts();
  const workouts = loaded ?? NONE;
  const [choosing, setChoosing] = useState(false);

  const week = startOfWeek(today, settings.weekStartsOn);
  const doneDays = new Set(workouts.filter((w) => w.day >= week && w.day <= today).map((w) => w.day)).size;
  const planned = plannedDaysPerWeek(routines);
  const streak = useMemo(
    () => weekStreak(workouts.map((w) => w.day), settings.weekStartsOn, today),
    [workouts, settings.weekStartsOn, today],
  );
  const next = nextRoutine(routines, workouts, today, weekdayOf(today));
  const trainedToday = workouts.filter((w) => w.day === today);

  return (
    <Screen
      title="Today"
      overline={formatDay(today, 'weekday')}
      actions={
        <IconLink label="Settings" to="/settings">
          <Settings2 size={22} aria-hidden />
        </IconLink>
      }
    >
      <div className={styles.week}>
        <WeekBarbell done={doneDays} planned={planned} />
        <p>
          <b>{planned > 0 ? `${doneDays} of ${planned}` : doneDays}</b>{' '}
          {planned > 0 ? 'training days this week' : doneDays === 1 ? 'training day this week' : 'training days this week'}
          {streak > 1 && <span> · {streak} weeks in a row</span>}
        </p>
      </div>

      <RehabToday />

      {active ? (
        <Card>
          <h2 className={styles.nextName}>{active.name}</h2>
          <p className={styles.quiet}>This workout is still going.</p>
          <div className={styles.buttons}>
            <LinkButton to="/workout" variant="primary" size="l" full icon={<Play size={20} aria-hidden />}>
              Continue workout
            </LinkButton>
          </div>
        </Card>
      ) : next ? (
        <NextUp
          routine={next.routine}
          when={next.plannedToday ? 'Planned for today' : trainedToday.length > 0 ? 'Up next' : 'Next in line'}
          workouts={workouts}
          onOther={() => setChoosing(true)}
        />
      ) : (
        <Card>
          <h2 className={styles.nextName}>Start training</h2>
          <p className={styles.quiet}>Pick a ready-made program, build your own routine, or just begin and add exercises as you go.</p>
          <div className={styles.buttons}>
            <LinkButton to="/programs" variant="primary" size="l" full icon={<ClipboardList size={20} aria-hidden />}>
              Pick a program
            </LinkButton>
            <LinkButton to="/routines/new" size="l" full icon={<Plus size={20} aria-hidden />}>
              Build a routine
            </LinkButton>
            <Button size="l" full icon={<Dumbbell size={20} aria-hidden />} onClick={() => void start()}>
              Start an empty workout
            </Button>
          </div>
        </Card>
      )}

      {trainedToday.length > 0 && (
        <Section title="Done today">
          <List>
            {trainedToday.map((w) => (
              <Row key={w.id} to={`/history/${w.id}`} title={w.name} detail={`${w.entries.length} exercises`} />
            ))}
          </List>
        </Section>
      )}

      <ReadinessCard />
      {workouts.length > 0 && <WorkOn workouts={workouts} />}
      {loaded && <BackupReminder count={workouts.length} lastBackupAt={settings.lastBackupAt} />}

      <MenuSheet
        open={choosing}
        onClose={() => setChoosing(false)}
        title="Start something else"
        items={[
          ...routines.map((r) => ({
            label: r.name,
            detail: r.items.length === 1 ? '1 exercise' : `${r.items.length} exercises`,
            icon: <ClipboardList size={20} />,
            onSelect: () => void start({ routineId: r.id }),
          })),
          { label: 'Empty workout', icon: <Plus size={20} />, onSelect: () => void start() },
        ]}
      />
    </Screen>
  );
}

function NextUp({
  routine,
  when,
  workouts,
  onOther,
}: {
  routine: Routine;
  when: string;
  workouts: readonly Workout[];
  onOther: () => void;
}) {
  const exercises = useExercises();
  const last = workouts.find((w) => w.routineId === routine.id);
  const shown = routine.items.slice(0, 6);
  return (
    <Card>
      <p className={styles.quiet}>
        {when}
        {last && ` · last done ${relativeDay(last.day).toLowerCase()}`}
      </p>
      <h2 className={styles.nextName}>{routine.name}</h2>
      <ul className={styles.items}>
        {shown.map((item) => (
          <li key={item.id}>
            <span>{exerciseOr(exercises, item.exerciseId).name}</span>
            <span className="num">{describeTarget(item)}</span>
          </li>
        ))}
        {routine.items.length > shown.length && (
          <li className={styles.quiet}>and {routine.items.length - shown.length} more</li>
        )}
      </ul>
      <div className={styles.buttons}>
        <Button
          variant="primary"
          size="l"
          full
          icon={<Play size={20} aria-hidden />}
          onClick={() => void start({ routineId: routine.id })}
        >
          Start {routine.name}
        </Button>
        <Button full onClick={onOther} icon={<ChevronDown size={18} aria-hidden />}>
          Something else
        </Button>
      </div>
    </Card>
  );
}

/** Up to three muscles that are furthest behind, with why, and what to do for them. */
function WorkOn({ workouts }: { workouts: Workout[] }) {
  const today = useToday();
  const goals = useGoals();
  const exercises = useExercises();
  const plans = usePlans();
  const measurements = useMeasurements();
  const { volumeMinRpe } = useSettings();
  const top = useMemo(
    () =>
      musclesToWorkOn({
        goals,
        workouts,
        exercises,
        measurements: measurements ?? [],
        minRpe: volumeMinRpe,
        today,
      }).slice(0, 3),
    [goals, workouts, exercises, measurements, volumeMinRpe, today],
  );
  if (top.length === 0) return null;
  return (
    <Section title="Worth training next" action={<SectionLink to="/progress">All muscles</SectionLink>}>
      <List>
        {top.map((m) => {
          const ideas = exercisesFor(m.muscle, exercises, workouts, plans, 2).map((e) => e.name);
          return (
            <Row
              key={m.muscle}
              to={`/progress/muscles/${m.muscle}`}
              title={MUSCLE_NAMES[m.muscle]}
              detail={
                <>
                  {m.reasons.join(' ')}
                  {ideas.length > 0 && <span className={styles.ideas}>Try {ideas.join(' or ')}.</span>}
                </>
              }
            />
          );
        })}
      </List>
    </Section>
  );
}

function BackupReminder({ count, lastBackupAt }: { count: number; lastBackupAt: number | null }) {
  const days = lastBackupAt === null ? null : daysBetween(dayKey(lastBackupAt), dayKey());
  if (count < BACKUP_WORKOUTS || (days !== null && days < BACKUP_DAYS)) return null;
  return (
    <Notice
      title={days === null ? 'Back up your workouts' : `Last backup: ${days} days ago`}
      action={
        <LinkButton to="/settings/backup" size="s" icon={<HardDriveDownload size={16} aria-hidden />}>
          Make a backup
        </LinkButton>
      }
    >
      Everything is only on this phone. If you lose it or delete the app, a backup file is the only way back.
    </Notice>
  );
}
