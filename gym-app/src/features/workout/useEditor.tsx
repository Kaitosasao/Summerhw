import { ArrowDown, ArrowUp, Columns2, Flame, NotebookPen, Plus, Repeat2, Timer, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useExercises, usePlans, useSettings, useWorkouts } from '@/data/stores';
import { describeRest, SIDE_NAMES } from '@/domain/describe';
import { effortChoices, effortHint, effortName } from '@/domain/effort';
import { barWeight, exerciseOr } from '@/domain/exercises';
import { fieldsFor, ghostValues, missingField, resolveValues, type ValueKey } from '@/domain/prefill';
import { incrementFor } from '@/domain/progression';
import { RECORD_NAMES, recordsBroken, recordsInSession } from '@/domain/records';
import { rulesForExercise } from '@/domain/rehab';
import { isDone, sessionsFor } from '@/domain/sessions';
import type { EntrySuggestion, ExerciseSession, Id, SetKind, Workout, WorkoutEntry, WorkoutSet } from '@/domain/types';
import { formatWeight } from '@/domain/units';
import * as ops from '@/domain/workoutOps';
import { describeSet } from '@/domain/describe';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { attempt, Button, Chips, confirm, MenuSheet, PlateGuide, Segmented, Select, Sheet, TextArea, toast } from '@/ui';
import { FIELD_NAMES, stepValue, textToValue, typeKey } from './cells';
import { EntryCard, type ActiveCell, type EntryActions } from './EntryCard';
import styles from './Editor.module.css';
import { allowedByPlan, restFor, type Log } from './log';
import { Pad } from './Pad';

type Picking = { kind: 'add' } | { kind: 'replace'; entryId: Id } | null;
type Open = { kind: 'entry' | 'note' | 'rest'; entryId: Id } | { kind: 'set'; entryId: Id; setId: Id } | null;

const COULDNT = 'Couldn’t save that.';
const NO_RECORDS: ReadonlySet<Id> = new Set();
const NONE: readonly Workout[] = [];
const RESTS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300];

/** Three white lights, the sign for a good lift. */
const lights = (
  <span className={styles.lights} aria-hidden>
    <i />
    <i />
    <i />
  </span>
);

/**
 * Everything for logging sets: the list of exercises, the number pad and the
 * menus. Used for the workout in progress and for editing past ones.
 */
export function useEditor(workout: Workout, log: Log): { list: ReactNode; pad: ReactNode; add: () => void } {
  const settings = useSettings();
  const exercises = useExercises();
  const plans = usePlans();
  const history = useWorkouts() ?? NONE;
  const [active, setActive] = useState<ActiveCell | null>(null);
  const [picking, setPicking] = useState<Picking>(null);
  const [open, setOpen] = useState<Open>(null);
  const { units, effortScale } = settings;

  // The handlers below stay the same between renders, so cards that didn't
  // change don't have to redraw while typing. They read the latest state here.
  const now = useRef({ workout, active, exercises, plans, history, settings });
  useEffect(() => {
    now.current = { workout, active, exercises, plans, history, settings };
  });

  const ids = useMemo(() => workout.exerciseIds.join('|'), [workout.exerciseIds]);
  const past = useMemo(() => {
    const map = new Map<Id, ExerciseSession[]>();
    for (const id of ids.split('|').filter(Boolean)) {
      map.set(id, sessionsFor(id, history, { excludeWorkoutId: workout.id, before: workout.startedAt }));
    }
    return map;
  }, [ids, history, workout.id, workout.startedAt]);

  const ghostOf = (entry: WorkoutEntry, setId: Id) =>
    ghostValues(entry, entry.sets.findIndex((s) => s.id === setId), past.get(entry.exerciseId)?.[0] ?? null);
  const pastRef = useRef(ghostOf);
  useEffect(() => {
    pastRef.current = ghostOf;
  });

  const locate = useCallback((entryId: Id, setId?: Id) => {
    const { exercises: all, plans: p } = now.current;
    const w = log.current() ?? now.current.workout;
    const entry = w.entries.find((e) => e.id === entryId);
    const set = entry?.sets.find((s) => s.id === setId);
    const exercise = exerciseOr(all, entry?.exerciseId ?? '');
    return { workout: w, entry, set, exercise, rules: rulesForExercise(exercise, p) };
  }, [log]);

  const openCell = useCallback((entryId: Id, setId: Id, field: ValueKey) => {
    setActive({ entryId, setId, field, text: null });
  }, []);

  const lastEdit = useRef<Promise<unknown>>(Promise.resolve());
  const editSet = useCallback(
    async (entryId: Id, setId: Id, change: Partial<Pick<WorkoutSet, ValueKey | 'rpe' | 'kind' | 'note' | 'pain'>>) => {
      const { rules } = locate(entryId, setId);
      const write = attempt(COULDNT, () =>
        log.change((w) => ops.editSet(w, entryId, setId, change, { rules, units: now.current.settings.units })),
      );
      lastEdit.current = write;
      await write;
    },
    [locate, log],
  );

  const tick = useCallback(
    async (entryId: Id, setId: Id) => {
      // A number typed just now has to be in before the set is logged.
      await lastEdit.current;
      const { workout: latest, entry, set, exercise, rules } = locate(entryId, setId);
      if (!entry || !set || isDone(set)) return;
      const values = resolveValues(set, pastRef.current(entry, setId));
      const missing = missingField(exercise.metric, values);
      if (missing) {
        openCell(entryId, setId, missing);
        return;
      }
      if (!(await allowedByPlan(latest, entryId, setId, exercise, rules, values))) return;
      const saved = await attempt('Couldn’t log the set.', () =>
        log.change((w) =>
          ops.completeSet(w, entryId, setId, values, {
            now: log.now(),
            units: now.current.settings.units,
            rules,
            restSec: log.live ? restFor(exercise, entry.restSec) : 0,
          }),
        ),
      );
      if (!saved) return;
      setActive(null);
      if (!log.live) return;
      const sessions = sessionsFor(exercise.id, now.current.history, { excludeWorkoutId: saved.id });
      const mine = saved.entries.filter((e) => e.exerciseId === exercise.id).flatMap((e) => e.sets);
      const done = mine.find((s) => s.id === setId);
      if (!done) return;
      const earlier = [...sessions.flatMap((s) => s.sets), ...mine.filter((s) => s.id !== setId)];
      const [best] = recordsBroken(done, earlier, exercise.metric);
      if (best) {
        const text = describeSet(done, exercise.metric, now.current.settings.units);
        toast(
          <>
            <b>{RECORD_NAMES[best]}</b>
            <br />
            {exercise.name}, {text}
          </>,
          { icon: lights, duration: 5000 },
        );
      }
    },
    [locate, log, openCell],
  );

  const actions = useMemo<EntryActions>(
    () => ({
      open: openCell,
      tick: (e, s) => void tick(e, s),
      untick: (e, s) => void attempt(COULDNT, () => log.change((w) => ops.reopenSet(w, e, s))),
      addSet: (e) => void attempt(COULDNT, () => log.change((w) => ops.mapEntry(w, e, (x) => ops.addSet(x)))),
      setMenu: (entryId, setId) => {
        setActive(null);
        setOpen({ kind: 'set', entryId, setId });
      },
      menu: (entryId) => {
        setActive(null);
        setOpen({ kind: 'entry', entryId });
      },
      dismiss: (entryId: Id, s: EntrySuggestion) =>
        void attempt(COULDNT, () =>
          log.change((w) => ops.mapEntry(w, entryId, (e) => ops.dismissSuggestion(e, s.side, now.current.history))),
        ),
    }),
    [log, openCell, tick],
  );

  // Keep the cell being typed in visible above the pad.
  const activeKey = active ? `${active.setId}:${active.field}` : null;
  useEffect(() => {
    if (!activeKey) return;
    document.querySelector(`[data-cell="${activeKey}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeKey]);

  // ---------------------------------------------------------------- the pad

  const cell = active ? locateNow(workout, active) : null;
  let pad: ReactNode = null;
  if (active && cell) {
    const { entry, set } = cell;
    const exercise = exerciseOr(exercises, entry.exerciseId);
    const { field } = active;
    const fields = fieldsFor(exercise.metric);
    const next = fields[fields.indexOf(field) + 1] ?? null;
    const value = set[field] ?? ghostOf(entry, set.id)[field];
    const step =
      field === 'weightKg' ? incrementFor(exercise, units) : field === 'seconds' ? 5 : field === 'meters' ? 100 : 1;
    const assisted = field === 'weightKg' && exercise.metric === 'reps';
    const type = (text: string) => {
      setActive({ ...active, text });
      void editSet(entry.id, set.id, { [field]: textToValue(field, text, units) });
    };
    const bar = field === 'weightKg' ? barWeight(exercise, settings) : null;
    const flip = () => {
      const now = active.text ?? (value === null ? '' : formatWeight(value, units).replace('-', '−'));
      type(now.startsWith('−') ? now.slice(1) : `−${now}`);
    };
    pad = (
      <Pad
        title={`${FIELD_NAMES[field]}, ${exercise.name}`}
        point={field === 'weightKg' || field === 'meters'}
        stepLabel={
          field === 'weightKg' ? formatWeight(step, units, true) : field === 'seconds' ? '5 s' : field === 'meters' ? '100 m' : '1 rep'
        }
        onKey={(key) => type(typeKey(field, active.text ?? '', key))}
        onStep={(direction) => {
          setActive({ ...active, text: null });
          void editSet(entry.id, set.id, { [field]: stepValue(value, step, direction, assisted) });
        }}
        nextLabel={next ? 'Next' : isDone(set) ? 'Done' : 'Log set'}
        finishes={!next && !isDone(set)}
        onNext={() => {
          if (next) openCell(entry.id, set.id, next);
          else if (isDone(set)) setActive(null);
          else void tick(entry.id, set.id);
        }}
        onClose={() => setActive(null)}
      >
        {assisted ? (
          <Button size="s" onClick={flip}>
            {(value ?? 0) < 0 || active.text?.startsWith('−') ? 'Assistance: on' : 'Using assistance?'}
          </Button>
        ) : bar !== null && value !== null ? (
          <PlateGuide weightKg={value} barKg={bar} platesKg={settings.platesKg} units={units} />
        ) : field !== 'weightKg' && field !== 'meters' && exercise.metric !== 'cardio' && set.kind !== 'warmup' ? (
          <EffortChips scale={effortScale} value={set.rpe} onChange={(rpe) => void editSet(entry.id, set.id, { rpe })} />
        ) : null}
      </Pad>
    );
  }

  // -------------------------------------------------------------- the menus

  const entryOpen = open ? workout.entries.find((e) => e.id === open.entryId) : undefined;
  const entryExercise = entryOpen ? exerciseOr(exercises, entryOpen.exerciseId) : null;
  const setOpenNow = open?.kind === 'set' ? entryOpen?.sets.find((s) => s.id === open.setId) : undefined;
  const at = entryOpen ? workout.entries.indexOf(entryOpen) : -1;
  const change = (fn: (w: Workout) => Workout) => void attempt(COULDNT, () => log.change(fn));

  const warmups = () => {
    if (!entryOpen || !entryExercise) return;
    const first = entryOpen.sets.find((s) => s.kind === 'working');
    const weight = first ? resolveValues(first, ghostOf(entryOpen, first.id)).weightKg : null;
    const plan = weight === null ? [] : ops.warmupPlan(weight, barWeight(entryExercise, settings), units);
    if (plan.length === 0) {
      toast(weight === null ? 'Fill in a working weight first.' : 'That weight is light enough to start with.');
      return;
    }
    change((w) => ops.mapEntry(w, entryOpen.id, (e) => ops.addWarmups(e, plan)));
  };

  const removeEntry = async () => {
    if (!entryOpen || !entryExercise) return;
    const done = entryOpen.sets.filter(isDone).length;
    if (
      done > 0 &&
      !(await confirm({
        title: `Remove ${entryExercise.name}?`,
        body: done === 1 ? 'The set you logged goes too.' : `The ${done} sets you logged go too.`,
        action: 'Remove exercise',
        danger: true,
      }))
    ) {
      return;
    }
    const index = at;
    const removed = entryOpen;
    change((w) => ops.removeEntry(w, removed.id));
    toast('Exercise removed.', {
      action: {
        label: 'Undo',
        run: () =>
          change((w) => {
            const entries = [...w.entries];
            entries.splice(index, 0, removed);
            return { ...w, entries, exerciseIds: [...new Set(entries.map((e) => e.exerciseId))] };
          }),
      },
    });
  };

  const list = (
    <>
      {workout.entries.map((entry) => {
        const exercise = exerciseOr(exercises, entry.exerciseId);
        return (
          <EntryCardWithRules
            key={entry.id}
            entry={entry}
            exercise={exercise}
            sessions={past.get(entry.exerciseId)}
            plans={plans}
            settings={settings}
            active={active?.entryId === entry.id ? active : null}
            live={log.live}
            actions={actions}
          />
        );
      })}

      <ExercisePicker
        open={picking !== null}
        multiple={picking?.kind === 'add'}
        title={picking?.kind === 'replace' ? 'Replace with' : 'Add exercises'}
        already={workout.exerciseIds}
        onClose={() => setPicking(null)}
        onPick={(chosen) => {
          const target = picking;
          void attempt('Couldn’t add the exercise.', async () => {
            if (target?.kind === 'replace') await log.replace(target.entryId, chosen[0] as Id);
            else await log.add(chosen);
          });
        }}
      />

      <MenuSheet
        open={open?.kind === 'entry'}
        onClose={() => setOpen(null)}
        title={entryExercise?.name ?? ''}
        items={
          entryOpen && entryExercise
            ? [
                {
                  label: 'Note for today',
                  icon: <NotebookPen size={20} />,
                  onSelect: () => setOpen({ kind: 'note', entryId: entryOpen.id }),
                },
                entryExercise.metric === 'weightReps' && {
                  label: 'Add warm-up sets',
                  icon: <Flame size={20} />,
                  onSelect: warmups,
                },
                log.live && {
                  label: 'Rest time',
                  detail: describeRest(restFor(entryExercise, entryOpen.restSec)),
                  icon: <Timer size={20} />,
                  onSelect: () => setOpen({ kind: 'rest', entryId: entryOpen.id }),
                },
                entryExercise.unilateral && {
                  label: entryOpen.splitSides ? 'Log both sides together' : 'Log left and right apart',
                  icon: <Columns2 size={20} />,
                  onSelect: () =>
                    change((w) => ops.mapEntry(w, entryOpen.id, (e) => ops.setSplitSides(e, !e.splitSides))),
                },
                {
                  label: 'Replace exercise',
                  icon: <Repeat2 size={20} />,
                  onSelect: () => setPicking({ kind: 'replace', entryId: entryOpen.id }),
                },
                at > 0 && {
                  label: 'Move up',
                  icon: <ArrowUp size={20} />,
                  onSelect: () => change((w) => ops.moveEntry(w, entryOpen.id, -1)),
                },
                at < workout.entries.length - 1 && {
                  label: 'Move down',
                  icon: <ArrowDown size={20} />,
                  onSelect: () => change((w) => ops.moveEntry(w, entryOpen.id, 1)),
                },
                {
                  label: 'Remove exercise',
                  icon: <Trash2 size={20} />,
                  danger: true,
                  onSelect: () => void removeEntry(),
                },
              ]
            : []
        }
      />

      {entryOpen && open?.kind === 'note' && (
        <NoteSheet
          title="Note for today"
          value={entryOpen.note}
          onSave={(note) => change((w) => ops.mapEntry(w, entryOpen.id, (e) => ({ ...e, note })))}
          onClose={() => setOpen(null)}
        />
      )}

      {entryOpen && entryExercise && (
        <Sheet open={open?.kind === 'rest'} onClose={() => setOpen(null)} title="Rest time">
          <Select
            label={`After each set of ${entryExercise.name}`}
            value={entryOpen.restSec === null ? 'default' : String(entryOpen.restSec)}
            onChange={(v) =>
              change((w) =>
                ops.mapEntry(w, entryOpen.id, (e) => ({ ...e, restSec: v === 'default' ? null : Number(v) })),
              )
            }
            options={[
              { value: 'default', label: `Usual (${describeRest(restFor(entryExercise, null))})` },
              ...[...new Set([...RESTS, ...(entryOpen.restSec === null ? [] : [entryOpen.restSec])])]
                .sort((a, b) => a - b)
                .map((s) => ({ value: String(s), label: describeRest(s) })),
            ]}
          />
        </Sheet>
      )}

      {setOpenNow && entryOpen && entryExercise && (
        <SetSheet
          key={setOpenNow.id}
          set={setOpenNow}
          title={`${entryExercise.name}${setOpenNow.side ? `, ${SIDE_NAMES[setOpenNow.side].toLowerCase()}` : ''}`}
          scale={effortScale}
          rateable={entryExercise.metric !== 'cardio'}
          onChange={(c) => void editSet(entryOpen.id, setOpenNow.id, c)}
          onRemove={() => {
            const removed = setOpenNow;
            const index = entryOpen.sets.indexOf(removed);
            const { id } = entryOpen;
            setOpen(null);
            change((w) => ops.mapEntry(w, id, (e) => ops.removeSet(e, removed.id)));
            toast('Set removed.', {
              action: {
                label: 'Undo',
                run: () =>
                  change((w) =>
                    ops.mapEntry(w, id, (e) => {
                      const sets = [...e.sets];
                      sets.splice(index, 0, removed);
                      return { ...e, sets };
                    }),
                  ),
              },
            });
          }}
          onClose={() => setOpen(null)}
        />
      )}
      <Button size="l" full icon={<Plus size={20} aria-hidden />} onClick={() => setPicking({ kind: 'add' })}>
        {workout.entries.length === 0 ? 'Add exercises' : 'Add exercise'}
      </Button>
    </>
  );

  return { list, pad, add: () => setPicking({ kind: 'add' }) };
}

function locateNow(workout: Workout, active: ActiveCell): { entry: WorkoutEntry; set: WorkoutSet } | null {
  const entry = workout.entries.find((e) => e.id === active.entryId);
  const set = entry?.sets.find((s) => s.id === active.setId);
  return entry && set ? { entry, set } : null;
}

/** Works out the rules and records only when something they depend on changes. */
function EntryCardWithRules({
  sessions,
  plans,
  ...rest
}: Omit<Parameters<typeof EntryCard>[0], 'rules' | 'records' | 'previous'> & {
  sessions: ExerciseSession[] | undefined;
  plans: Parameters<typeof rulesForExercise>[1];
}) {
  const { exercise, entry } = rest;
  const rules = useMemo(() => rulesForExercise(exercise, plans), [exercise, plans]);
  const records = useMemo(() => {
    if (!sessions || sessions.length === 0) return NO_RECORDS;
    return new Set(recordsInSession(entry.sets, sessions, exercise.metric).keys());
  }, [entry.sets, sessions, exercise.metric]);
  return <EntryCard {...rest} rules={rules} records={records} previous={sessions?.[0] ?? null} />;
}

/** "How many more could you have done?" as a row of chips. Tap again to clear. */
export function EffortChips({
  scale,
  value,
  onChange,
}: {
  scale: 'rir' | 'rpe';
  value: number | null;
  onChange: (rpe: number | null) => void;
}) {
  return (
    <div className={styles.effort}>
      <span className={styles.effortName}>{effortName(scale)}</span>
      <Chips
        label={scale === 'rir' ? 'Reps you had left' : 'Effort, 6 to 10'}
        options={effortChoices(scale).map((c) => ({ value: c.rpe, label: c.label, name: `${c.label}, ${c.hint}` }))}
        isOn={(rpe) => rpe === value}
        onToggle={(rpe) => onChange(rpe === value ? null : rpe)}
      />
    </div>
  );
}

export function NoteSheet({
  title,
  value,
  onSave,
  onClose,
}: {
  title: string;
  value: string;
  onSave: (note: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(value);
  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      dismissible={text === value}
      footer={
        <Button
          variant="primary"
          size="l"
          full
          onClick={() => {
            onSave(text.trim());
            onClose();
          }}
        >
          Save note
        </Button>
      }
    >
      <TextArea label={title} hideLabel value={text} onChange={setText} rows={4} />
    </Sheet>
  );
}

function SetSheet({
  set,
  title,
  scale,
  rateable,
  onChange,
  onRemove,
  onClose,
}: {
  set: WorkoutSet;
  title: string;
  scale: 'rir' | 'rpe';
  rateable: boolean;
  onChange: (change: Partial<Pick<WorkoutSet, 'kind' | 'rpe' | 'note'>>) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState(set.note);
  const close = () => {
    if (note.trim() !== set.note) onChange({ note: note.trim() });
    onClose();
  };
  return (
    <Sheet
      open
      onClose={close}
      title={title}
      footer={
        <>
          <Button variant="primary" size="l" full onClick={close}>
            Done
          </Button>
          <Button variant="danger" size="l" full onClick={onRemove}>
            Remove set
          </Button>
        </>
      }
    >
      <div className={styles.sheet}>
        <Segmented<SetKind>
          label="Kind of set"
          value={set.kind}
          onChange={(kind) => onChange({ kind })}
          options={[
            { value: 'warmup', label: 'Warm-up' },
            { value: 'working', label: 'Working' },
            { value: 'drop', label: 'Drop set' },
          ]}
        />
        {rateable && set.kind !== 'warmup' && (
          <div>
            <p className={styles.question}>
              {scale === 'rir' ? 'How many more reps could you have done?' : 'How hard was it?'}
              {set.rpe !== null && <span> {effortHint(set.rpe)}</span>}
            </p>
            <EffortChips scale={scale} value={set.rpe} onChange={(rpe) => onChange({ rpe })} />
          </div>
        )}
        <TextArea label="Note" value={note} onChange={setNote} rows={2} />
      </div>
    </Sheet>
  );
}
