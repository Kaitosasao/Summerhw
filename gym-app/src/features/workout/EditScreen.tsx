import { useState } from 'react';
import { goBack } from '@/app/router';
import { useWorkouts } from '@/data/stores';
import { saveWorkout } from '@/data/workouts';
import { dayKey, timeInputValue, timestampAt } from '@/domain/dates';
import { countOpenSets, isDone } from '@/domain/sessions';
import type { Id, Workout } from '@/domain/types';
import { attempt, Button, confirm, DateField, EmptyState, NumberField, Screen, TextArea, TextField, TimeField, toast } from '@/ui';
import { useDraftLog } from './log';
import { useEditor } from './useEditor';
import styles from './Summary.module.css';

/** Change a workout from the past. Nothing is saved until the user says so. */
export function EditScreen({ id }: { id: Id }) {
  const workouts = useWorkouts();
  const workout = workouts?.find((w) => w.id === id);
  if (!workout) {
    return (
      <Screen title="Edit workout" back="/history">
        {workouts && <EmptyState title="This workout doesn’t exist any more" />}
      </Screen>
    );
  }
  return <Editing key={workout.id} original={workout} />;
}

function Editing({ original }: { original: Workout }) {
  const { log, draft, changed } = useDraftLog(original);
  const { list, pad } = useEditor(draft, log);
  const [day, setDay] = useState(original.day);
  const [time, setTime] = useState(timeInputValue(original.startedAt));
  const [minutes, setMinutes] = useState<number | null>(
    Math.round(((original.endedAt ?? original.startedAt) - original.startedAt) / 60_000),
  );
  const back = `/history/${original.id}`;
  const moved = day !== original.day || time !== timeInputValue(original.startedAt);

  const save = async () => {
    const open = countOpenSets(draft);
    if (
      open > 0 &&
      !(await confirm({
        title: 'Some sets aren’t ticked',
        body: `${open} ${open === 1 ? 'set' : 'sets'} without a tick won’t be saved.`,
        action: 'Save the rest',
      }))
    ) {
      return;
    }
    const startedAt = moved ? timestampAt(day, time) : original.startedAt;
    const shift = startedAt - original.startedAt;
    const entries = draft.entries
      .map((e) => ({
        ...e,
        sets: e.sets.filter(isDone).map((s) => ({ ...s, completedAt: (s.completedAt as number) + shift })),
      }))
      .filter((e) => e.sets.length > 0);
    if (entries.length === 0) {
      toast('Tick at least one set, or delete the workout instead.');
      return;
    }
    const saved = await attempt('Couldn’t save the workout.', () =>
      saveWorkout({ ...draft, entries, day, startedAt, endedAt: startedAt + (minutes ?? 0) * 60_000, rest: null }),
    );
    if (saved) {
      goBack(back);
      toast('Workout saved.');
    }
  };

  const cancel = async () => {
    const dirty = changed || moved;
    if (dirty && !(await confirm({ title: 'Throw away your changes?', action: 'Throw away', danger: true }))) return;
    goBack(back);
  };

  return (
    <Screen
      title="Edit workout"
      heading={<h1 className={styles.barTitle}>Edit workout</h1>}
      actions={
        <Button variant="primary" size="s" onClick={() => void save()}>
          Save
        </Button>
      }
      footer={
        pad ?? (
          <Button full onClick={() => void cancel()}>
            Cancel
          </Button>
        )
      }
    >
      <TextField label="Name" value={draft.name} onChange={(name) => void log.change((w) => ({ ...w, name }))} />
      <div className={styles.when}>
        <DateField label="Date" value={day} max={dayKey()} onChange={(d) => d && setDay(d)} />
        <TimeField label="Started" value={time} onChange={(t) => t && setTime(t)} />
        <NumberField label="Length" unit="min" whole max={1440} value={minutes} onChange={setMinutes} />
      </div>
      {list}
      <TextArea label="Workout note" value={draft.note} onChange={(note) => void log.change((w) => ({ ...w, note }))} />
    </Screen>
  );
}
