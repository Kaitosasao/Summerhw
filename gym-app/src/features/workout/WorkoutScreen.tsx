import { NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useActiveWorkout, useSettings } from '@/data/stores';
import { formatTime } from '@/domain/dates';
import { countDoneSets, lastActivity } from '@/domain/sessions';
import type { Workout } from '@/domain/types';
import { formatClock, formatMinutes } from '@/domain/units';
import { attempt, Button, confirm, EmptyState, LinkButton, Menu, Notice, Screen, useNow } from '@/ui';
import styles from './Editor.module.css';
import { discard, finish } from './finish';
import { useLiveLog, type Log } from './log';
import { RestDock } from './RestDock';
import { NoteSheet, useEditor } from './useEditor';

/** The workout in progress. */
export function WorkoutScreen() {
  const workout = useActiveWorkout();
  if (!workout) {
    return (
      <Screen title="Workout" back="/">
        <EmptyState title="No workout in progress" action={<LinkButton to="/">Go to Today</LinkButton>}>
          Start one from Today or from a routine.
        </EmptyState>
      </Screen>
    );
  }
  return <Active key={workout.id} workout={workout} />;
}

function Active({ workout }: { workout: Workout }) {
  const log = useLiveLog(workout.id);
  const { list, pad } = useEditor(workout, log);
  const [sheet, setSheet] = useState<'name' | 'note' | null>(null);
  const change = (fn: (w: Workout) => Workout) => void attempt('Couldn’t save that.', () => log.change(fn));

  const remove = async () => {
    const done = countDoneSets(workout);
    const yes =
      done === 0 ||
      (await confirm({
        title: 'Delete this workout?',
        body: `You’ve logged ${done} ${done === 1 ? 'set' : 'sets'}.`,
        action: 'Delete workout',
        danger: true,
      }));
    if (yes) await discard(workout);
  };

  return (
    <Screen
      title={workout.name}
      back="/"
      heading={<Clock workout={workout} padOpen={pad !== null} />}
      actions={
        <>
          <Menu
            label="Workout options"
            title={workout.name}
            items={[
              { label: 'Rename', icon: <Pencil size={20} />, onSelect: () => setSheet('name') },
              { label: 'Workout note', icon: <NotebookPen size={20} />, onSelect: () => setSheet('note') },
              { label: 'Delete workout', icon: <Trash2 size={20} />, danger: true, onSelect: () => void remove() },
            ]}
          />
          <Button variant="primary" size="s" onClick={() => void finish(workout)}>
            Finish
          </Button>
        </>
      }
      footer={pad ?? <Dock workout={workout} log={log} />}
    >
      <Idle workout={workout} />
      {workout.entries.length === 0 && (
        <EmptyState title="What are you training?">
          Add an exercise and the numbers from last time fill themselves in.
        </EmptyState>
      )}
      {workout.note && <Notice title="Note">{workout.note}</Notice>}
      {list}
      {sheet && (
        <NoteSheet
          title={sheet === 'name' ? 'Workout name' : 'Workout note'}
          value={sheet === 'name' ? workout.name : workout.note}
          onSave={(text) => change((w) => (sheet === 'name' ? { ...w, name: text || w.name } : { ...w, note: text }))}
          onClose={() => setSheet(null)}
        />
      )}
    </Screen>
  );
}

/** Its own component, so the ticking doesn't redraw the list. */
function Dock({ workout, log }: { workout: Workout; log: Log }) {
  return <RestDock workout={workout} log={log} />;
}

function Clock({ workout, padOpen }: { workout: Workout; padOpen: boolean }) {
  const now = useNow(500);
  const rest = workout.rest ? Math.ceil((workout.rest.endsAt - now) / 1000) : 0;
  const elapsed = formatClock(Math.floor((now - workout.startedAt) / 1000));
  return (
    <div className={styles.clock}>
      <h1 className={styles.clockName}>{workout.name}</h1>
      <span className={`num ${styles.clockTime}`}>
        {padOpen && rest > 0 ? `Rest ${formatClock(rest)}` : elapsed}
      </span>
    </div>
  );
}

/** Nothing logged for a while: probably forgot to press finish. */
function Idle({ workout }: { workout: Workout }) {
  const { idleMinutes } = useSettings();
  const now = useNow(15_000);
  const [dismissed, setDismissed] = useState(0);
  const last = lastActivity(workout);
  const minutes = (now - last) / 60_000;
  if (minutes < idleMinutes || dismissed === last) return null;
  const done = countDoneSets(workout) > 0;
  return (
    <Notice
      tone="caution"
      title="Still training?"
      action={
        <>
          <Button size="s" variant="primary" onClick={() => void finish(workout, done ? last : now)}>
            {done ? `Finish at ${formatTime(last)}` : 'Finish'}
          </Button>
          <Button size="s" onClick={() => setDismissed(last)}>
            Keep going
          </Button>
        </>
      }
    >
      {done
        ? `Your last set was ${formatMinutes(minutes)} ago.`
        : `You started ${formatMinutes(minutes)} ago and haven’t logged a set.`}
    </Notice>
  );
}
