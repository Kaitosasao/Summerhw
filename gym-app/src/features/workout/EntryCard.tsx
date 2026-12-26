import { Check, Flame, NotebookPen, OctagonAlert, Plus, TriangleAlert, X } from 'lucide-react';
import { memo } from 'react';
import { describeRest, describeSet, describeTarget, SIDE_NAMES } from '@/domain/describe';
import { effortText } from '@/domain/effort';
import { fieldsFor, ghostValues, type ValueKey } from '@/domain/prefill';
import type { ExerciseRules } from '@/domain/rehab';
import { isDone } from '@/domain/sessions';
import type { EntrySuggestion, Exercise, ExerciseSession, Id, Settings, WorkoutEntry, WorkoutSet } from '@/domain/types';
import { formatWeight } from '@/domain/units';
import { Link } from '@/app/router';
import { IconButton } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { columnName, FIELD_NAMES, showText, showValue } from './cells';
import styles from './EntryCard.module.css';

export interface ActiveCell {
  entryId: Id;
  setId: Id;
  field: ValueKey;
  /** What's been typed. null = nothing yet, the cell shows its value. */
  text: string | null;
}

export interface EntryActions {
  open: (entryId: Id, setId: Id, field: ValueKey) => void;
  tick: (entryId: Id, setId: Id) => void;
  untick: (entryId: Id, setId: Id) => void;
  addSet: (entryId: Id) => void;
  setMenu: (entryId: Id, setId: Id) => void;
  menu: (entryId: Id) => void;
  dismiss: (entryId: Id, suggestion: EntrySuggestion) => void;
}

function suggestionTitle(s: EntrySuggestion, settings: Settings): string {
  const weight = s.weightKg === null ? '' : formatWeight(s.weightKg, settings.units, true);
  const side = s.side ? `${SIDE_NAMES[s.side]}: ` : '';
  const text = {
    first: 'First time',
    addWeight: weight ? `Go up to ${weight}` : 'Go a little heavier',
    addReps: weight ? `${weight}, one more rep` : 'One more than last time',
    repeat: weight ? `Repeat ${weight}` : 'Repeat last time',
    reduce: weight ? `Go down to ${weight}` : 'Go a little lighter',
    deload: weight ? `Lighter day: ${weight}` : 'Take a lighter day',
    capped: weight ? `Stay at ${weight}` : 'Stay where you are',
    prescribed: 'From your rehab plan',
    blocked: 'Not in your rehab plan',
  }[s.kind];
  return side + text;
}

/** One exercise with its sets. */
export const EntryCard = memo(function EntryCard({
  entry,
  exercise,
  previous,
  rules,
  settings,
  active,
  records,
  live,
  actions,
}: {
  entry: WorkoutEntry;
  exercise: Exercise;
  /** The last time this exercise was done. */
  previous: ExerciseSession | null;
  rules: ExerciseRules;
  settings: Settings;
  active: ActiveCell | null;
  records: ReadonlySet<Id>;
  live: boolean;
  actions: EntryActions;
}) {
  const { units } = settings;
  const fields = fieldsFor(exercise.metric);
  const open = entry.sets.some((s) => !isDone(s));
  const suggestions = live && open ? entry.suggestions.filter((s) => s.status === 'open') : [];
  const notes = [
    rules.maxRangeDeg === null ? '' : `Range: up to ${rules.maxRangeDeg}°.`,
    ...rules.notes,
    rules.prescription?.note ?? '',
  ].filter(Boolean);
  const target = [
    entry.target ? describeTarget(entry.target) : '',
    entry.restSec === null ? '' : `rest ${describeRest(entry.restSec)}`,
  ].filter(Boolean);

  return (
    <section className={styles.card} aria-label={exercise.name}>
      <header className={styles.head}>
        <div className={styles.names}>
          <h2 className={styles.name}>
            <Link to={`/exercises/${exercise.id}`}>{exercise.name}</Link>
          </h2>
          {target.length > 0 && <p className={styles.target}>{target.join(' · ')}</p>}
        </div>
        <IconButton label={`Options for ${exercise.name}`} onClick={() => actions.menu(entry.id)}>
          <span className={styles.dots} aria-hidden>
            •••
          </span>
        </IconButton>
      </header>

      {rules.blocked !== null && (
        <p className={cx(styles.line, styles.stop)}>
          <OctagonAlert size={17} aria-hidden />
          <span>
            <b>Your rehab plan blocks this.</b> {rules.blocked}
          </span>
        </p>
      )}
      {rules.cautions.map((c) => (
        <p key={c} className={cx(styles.line, styles.caution)}>
          <TriangleAlert size={17} aria-hidden />
          <span>{c}</span>
        </p>
      ))}
      {notes.length > 0 && (
        <p className={styles.line}>
          <NotebookPen size={17} aria-hidden />
          <span>{notes.join(' ')}</span>
        </p>
      )}
      {(exercise.note || entry.note) && (
        <p className={styles.line}>
          <NotebookPen size={17} aria-hidden />
          <span className={styles.userNote}>{[exercise.note, entry.note].filter(Boolean).join('\n')}</span>
        </p>
      )}
      {rules.blocked === null &&
        suggestions.map((s) => (
          <div key={s.side ?? 'both'} className={styles.suggestion}>
            <p>
              <b>{suggestionTitle(s, settings)}.</b> {s.reason}
            </p>
            {s.kind !== 'prescribed' && s.kind !== 'first' && s.kind !== 'capped' && (
              <IconButton label="Dismiss this suggestion" onClick={() => actions.dismiss(entry.id, s)}>
                <X size={18} aria-hidden />
              </IconButton>
            )}
          </div>
        ))}

      <div className={styles.sets}>
        <div className={cx(styles.row, styles.columns)} aria-hidden>
          <span>Set</span>
          <span className={styles.previous}>Last time</span>
          {fields.map((f) => (
            <span key={f}>{columnName(f, exercise.metric, units)}</span>
          ))}
          <span />
        </div>
        {entry.sets.map((set, index) => (
          <SetRow
            key={set.id}
            set={set}
            index={index}
            entry={entry}
            exercise={exercise}
            previous={previous}
            settings={settings}
            active={active?.setId === set.id ? active : null}
            record={records.has(set.id)}
            actions={actions}
          />
        ))}
      </div>
      <button type="button" className={styles.add} onClick={() => actions.addSet(entry.id)}>
        <Plus size={18} aria-hidden /> Add set
      </button>
    </section>
  );
});

function label(entry: WorkoutEntry, index: number): { short: string; long: string } {
  const set = entry.sets[index] as WorkoutSet;
  const same = entry.sets.slice(0, index + 1).filter((s) => s.kind === set.kind && s.side === set.side).length;
  const side = set.side ? SIDE_NAMES[set.side] : '';
  const letter = side.charAt(0);
  if (set.kind === 'warmup') return { short: 'W', long: `Warm-up ${same} ${side}`.trim() };
  if (set.kind === 'drop') return { short: 'D', long: `Drop set ${same} ${side}`.trim() };
  return { short: `${same}${letter}`, long: `Set ${same} ${side}`.trim() };
}

function SetRow({
  set,
  index,
  entry,
  exercise,
  previous,
  settings,
  active,
  record,
  actions,
}: {
  set: WorkoutSet;
  index: number;
  entry: WorkoutEntry;
  exercise: Exercise;
  previous: ExerciseSession | null;
  settings: Settings;
  active: ActiveCell | null;
  record: boolean;
  actions: EntryActions;
}) {
  const { units, effortScale } = settings;
  const done = isDone(set);
  const ghost = ghostValues(entry, index, previous);
  const name = label(entry, index);
  const fields = fieldsFor(exercise.metric);

  const nth = entry.sets.slice(0, index).filter((s) => s.kind === set.kind && s.side === set.side).length;
  const before = (previous?.sets ?? []).filter((s) => s.kind === set.kind && (s.side === set.side || s.side === null))[nth];
  const last = before ? describeSet(before, exercise.metric, units).replace(/ (kg|lb)/, '') : '–';
  const sub = [set.rpe === null ? '' : effortText(set.rpe, effortScale), set.pain === null ? '' : `Pain ${set.pain}`]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className={cx(styles.set, done && styles.done)}>
      <div className={styles.row} role="group" aria-label={name.long}>
        <button
          type="button"
          className={cx(styles.number, set.kind !== 'working' && styles.special)}
          aria-label={`${name.long}, options`}
          onClick={() => actions.setMenu(entry.id, set.id)}
        >
          {name.short}
        </button>
        <span className={cx(styles.previous, 'num')}>{last}</span>
        {fields.map((field) => {
          const typing = active?.field === field;
          const value = set[field];
          const shown = value ?? ghost[field];
          const text =
            typing && active.text !== null
              ? showText(field, active.text)
              : shown === null
                ? ''
                : showValue(field, shown, units);
          // Extra weight on a bodyweight exercise is optional, so nothing isn't missing.
          const empty = field === 'weightKg' && exercise.metric !== 'weightReps' ? '–' : '';
          return (
            <button
              key={field}
              type="button"
              data-cell={`${set.id}:${field}`}
              className={cx(
                styles.cell,
                'num',
                typing && styles.typing,
                value === null && !(typing && active.text !== null) && styles.ghost,
              )}
              aria-label={`${FIELD_NAMES[field]}, ${text || 'empty'}`}
              aria-pressed={typing}
              onClick={() => actions.open(entry.id, set.id, field)}
            >
              {text || (typing ? ' ' : empty)}
            </button>
          );
        })}
        <button
          type="button"
          className={styles.tick}
          aria-pressed={done}
          aria-label={done ? `${name.long} done, tap to undo` : `Log ${name.long.toLowerCase()}`}
          onClick={() => (done ? actions.untick : actions.tick)(entry.id, set.id)}
        >
          <Check size={22} strokeWidth={3} aria-hidden />
        </button>
      </div>
      {(sub || record || set.note || set.limitWarnings.length > 0) && (
        <div className={styles.under}>
          {record && (
            <span className={styles.record}>
              <Flame size={14} aria-hidden /> Record
            </span>
          )}
          {sub && <span>{sub}</span>}
          {set.note && <span className={styles.userNote}>{set.note}</span>}
          {set.limitWarnings.map((w) => (
            <span key={w} className={styles.warning}>
              <TriangleAlert size={14} aria-hidden /> {w}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

