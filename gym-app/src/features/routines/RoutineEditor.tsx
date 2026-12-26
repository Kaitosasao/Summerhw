import { ArrowDown, ArrowUp, Plus, Repeat2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { blankRoutine, saveRoutine } from '@/data/routines';
import { useExercises, useGoals, useRoutines, useSettings } from '@/data/stores';
import { weekdayName, weekOrder } from '@/domain/dates';
import { describeRest, describeTarget } from '@/domain/describe';
import { effortChoices, effortName } from '@/domain/effort';
import { exerciseOr } from '@/domain/exercises';
import { newRoutineItem, restSecondsFor } from '@/domain/goals';
import type { Exercise, Id, ProgressionMethod, Routine, RoutineItem } from '@/domain/types';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { attempt, Button, Chips, confirm, EmptyState, goBack, IconButton, List, navigate, NumberField, Row, Screen, Section, Select, Sheet, Stepper, TextArea, TextField } from '@/ui';
import styles from './Routines.module.css';

export function RoutineEditor({ id }: { id: Id | null }) {
  const known = useRoutines().find((r) => r.id === id);
  const [blank] = useState(() => blankRoutine());
  if (id !== null && !known) {
    return (
      <Screen title="Edit routine" back="/routines">
        <EmptyState title="This routine doesn’t exist any more" />
      </Screen>
    );
  }
  return <Editing key={id ?? 'new'} original={known ?? blank} isNew={!known} />;
}

function Editing({ original, isNew }: { original: Routine; isNew: boolean }) {
  const exercises = useExercises();
  const goals = useGoals();
  const { weekStartsOn } = useSettings();
  const [draft, setDraft] = useState(original);
  const [picking, setPicking] = useState<'add' | Id | null>(null);
  const [editing, setEditing] = useState<Id | null>(null);
  const [busy, setBusy] = useState(false);
  const change = (c: Partial<Routine>) => setDraft((d) => ({ ...d, ...c }));
  const setItem = (id: Id, c: Partial<RoutineItem>) =>
    setDraft((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...c } : i)) }));
  const move = (index: number, by: 1 | -1) => {
    const items = [...draft.items];
    const [item] = items.splice(index, 1);
    items.splice(index + by, 0, item as RoutineItem);
    change({ items });
  };
  const open = draft.items.find((i) => i.id === editing);

  const save = async () => {
    setBusy(true);
    const saved = await attempt('Couldn’t save the routine.', () =>
      saveRoutine({ ...draft, name: draft.name.trim() || 'My routine', note: draft.note.trim() }),
    );
    setBusy(false);
    if (!saved) return;
    if (isNew) navigate(`/routines/${saved.id}`, { replace: true });
    else goBack(`/routines/${saved.id}`);
  };
  const cancel = async () => {
    if (draft !== original && !(await confirm({ title: 'Throw away your changes?', action: 'Throw away', danger: true }))) return;
    goBack('/routines');
  };

  return (
    <Screen
      title={isNew ? 'New routine' : 'Edit routine'}
      heading={<h1 className={styles.bar}>{isNew ? 'New routine' : 'Edit routine'}</h1>}
      footer={
        <div className={styles.footer}>
          <Button full onClick={() => void cancel()}>
            Cancel
          </Button>
          <Button variant="primary" full busy={busy} disabled={draft.items.length === 0} onClick={() => void save()}>
            Save
          </Button>
        </div>
      }
    >
      <TextField label="Name" value={draft.name} placeholder="Upper body" onChange={(name) => change({ name })} />
      <Section title="Days" hint="Optional. The routine shows up on Today on these days.">
        <Chips
          wrap
          label="Days"
          options={weekOrder(weekStartsOn).map((d) => ({ value: d, label: weekdayName(d), name: weekdayName(d, 'long') }))}
          isOn={(d) => draft.weekdays.includes(d)}
          onToggle={(d) =>
            change({ weekdays: draft.weekdays.includes(d) ? draft.weekdays.filter((x) => x !== d) : [...draft.weekdays, d].sort() })
          }
        />
      </Section>
      <Section title="Exercises" hint={draft.items.length > 0 ? 'Tap one to change its sets, reps and rest.' : undefined}>
        {draft.items.length > 0 && (
          <List>
            {draft.items.map((item, i) => {
              const name = exerciseOr(exercises, item.exerciseId).name;
              return (
                <Row
                  key={item.id}
                  title={name}
                  detail={describeTarget(item)}
                  onClick={() => setEditing(item.id)}
                  trailing={
                    <>
                      <IconButton label={`Move ${name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp size={18} aria-hidden />
                      </IconButton>
                      <IconButton label={`Move ${name} down`} disabled={i === draft.items.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown size={18} aria-hidden />
                      </IconButton>
                    </>
                  }
                />
              );
            })}
          </List>
        )}
        <Button full icon={<Plus size={18} aria-hidden />} onClick={() => setPicking('add')}>
          Add exercises
        </Button>
      </Section>
      <TextArea label="Note" value={draft.note} onChange={(note) => change({ note })} rows={2} />

      <ExercisePicker
        open={picking !== null}
        multiple={picking === 'add'}
        already={draft.items.map((i) => i.exerciseId)}
        onClose={() => setPicking(null)}
        onPick={(ids) => {
          const fresh = ids.map((id) => newRoutineItem(exerciseOr(exercises, id), goals));
          if (picking === 'add') change({ items: [...draft.items, ...fresh] });
          else change({ items: draft.items.map((i) => (i.id === picking ? (fresh[0] as RoutineItem) : i)) });
        }}
      />
      {open && (
        <ItemSheet
          key={open.id}
          item={open}
          exercise={exerciseOr(exercises, open.exerciseId)}
          usualRest={restSecondsFor(exerciseOr(exercises, open.exerciseId), goals)}
          onChange={(c) => setItem(open.id, c)}
          onReplace={() => {
            setEditing(null);
            setPicking(open.id);
          }}
          onRemove={() => {
            setEditing(null);
            change({ items: draft.items.filter((i) => i.id !== open.id) });
          }}
          onClose={() => {
            // Typed the wrong way round: swap instead of complaining.
            if (open.repMin !== null && open.repMax !== null && open.repMin > open.repMax) {
              setItem(open.id, { repMin: open.repMax, repMax: open.repMin });
            }
            setEditing(null);
          }}
        />
      )}
    </Screen>
  );
}

const RESTS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

function ItemSheet({
  item,
  exercise,
  usualRest,
  onChange,
  onReplace,
  onRemove,
  onClose,
}: {
  item: RoutineItem;
  exercise: Exercise;
  usualRest: number;
  onChange: (change: Partial<RoutineItem>) => void;
  onReplace: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { effortScale } = useSettings();
  const timed = exercise.metric === 'time' || exercise.metric === 'cardio';
  const rests = [...new Set([...RESTS, ...(item.restSec === null ? [] : [item.restSec])])].sort((a, b) => a - b);
  return (
    <Sheet
      open
      onClose={onClose}
      title={exercise.name}
      footer={
        <Button variant="primary" size="l" full onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className={styles.sheet}>
        <Stepper label="Sets" value={item.sets} min={1} max={20} onChange={(sets) => onChange({ sets })} />
        {timed ? (
          <NumberField label="Time per set" unit="seconds" whole max={36000} value={item.seconds} onChange={(seconds) => onChange({ seconds })} />
        ) : (
          <div className={styles.two}>
            <NumberField label="Reps from" whole min={1} max={999} value={item.repMin} onChange={(repMin) => onChange({ repMin })} />
            <NumberField label="to" whole min={1} max={999} value={item.repMax} onChange={(repMax) => onChange({ repMax })} />
          </div>
        )}
        <Select
          label="Rest after each set"
          value={item.restSec === null ? 'usual' : String(item.restSec)}
          onChange={(v) => onChange({ restSec: v === 'usual' ? null : Number(v) })}
          options={[
            { value: 'usual', label: `Usual (${describeRest(usualRest)})` },
            ...rests.map((s) => ({ value: String(s), label: describeRest(s) })),
          ]}
        />
        {!timed && (
          <>
            <Select
              label="How to get stronger"
              value={item.method ?? 'goal'}
              onChange={(v) => onChange({ method: v === 'goal' ? null : (v as ProgressionMethod) })}
              options={[
                { value: 'goal', label: 'Follow my goal' },
                { value: 'repRange', label: 'More reps first, then more weight' },
                { value: 'linear', label: 'More weight every time' },
                { value: 'manual', label: 'I decide myself' },
              ]}
            />
            <Select
              label={`Target effort (${effortName(effortScale)})`}
              value={item.targetRpe === null ? 'none' : String(item.targetRpe)}
              onChange={(v) => onChange({ targetRpe: v === 'none' ? null : Number(v) })}
              options={[
                { value: 'none', label: 'None' },
                ...effortChoices(effortScale).map((c) => ({ value: String(c.rpe), label: `${c.label}: ${c.hint}` })),
              ]}
            />
          </>
        )}
        <TextArea label="Note" value={item.note} onChange={(note) => onChange({ note })} rows={2} />
        <div className={styles.two}>
          <Button icon={<Repeat2 size={18} aria-hidden />} onClick={onReplace}>
            Replace
          </Button>
          <Button variant="danger" icon={<Trash2 size={18} aria-hidden />} onClick={onRemove}>
            Remove
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
