import { Minus, Plus } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { parseNumber } from '@/domain/units';
import { cx } from './cx';
import styles from './fields.module.css';

interface FieldFrame {
  label: string;
  /** Hide the label visually when the context already says it. */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
}

/** Label, control, then a hint or an error. */
export function Field({
  label,
  hideLabel = false,
  hint,
  error,
  htmlFor,
  describedBy,
  children,
}: FieldFrame & { htmlFor?: string; describedBy?: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={htmlFor} className={hideLabel ? 'sr-only' : styles.label}>
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p id={describedBy} className={cx(styles.hint, error && styles.error)}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

function useFieldIds(frame: FieldFrame) {
  const id = useId();
  const note = `${id}-note`;
  return {
    id,
    note,
    aria: {
      'aria-describedby': frame.hint || frame.error ? note : undefined,
      'aria-invalid': frame.error ? true : undefined,
    },
  };
}

export interface TextFieldProps extends FieldFrame {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'text' | 'search' | 'email' | 'tel' | 'url';
  autoComplete?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words';
  maxLength?: number;
  onEnter?: () => void;
  icon?: ReactNode;
}

export function TextField({
  value,
  onChange,
  placeholder,
  type = 'text',
  autoComplete = 'off',
  autoCapitalize = 'sentences',
  maxLength = 200,
  onEnter,
  icon,
  ...frame
}: TextFieldProps) {
  const { id, note, aria } = useFieldIds(frame);
  return (
    <Field {...frame} htmlFor={id} describedBy={note}>
      <div className={styles.box}>
        {icon && <span className={styles.boxIcon}>{icon}</span>}
        <input
          {...aria}
          id={id}
          type={type}
          className={styles.input}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCapitalize={autoCapitalize}
          autoCorrect={type === 'text' ? undefined : 'off'}
          spellCheck={false}
          maxLength={maxLength}
          enterKeyHint={onEnter ? 'done' : type === 'search' ? 'search' : undefined}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            if (type === 'search') e.currentTarget.blur();
            onEnter?.();
          }}
        />
      </div>
    </Field>
  );
}

export interface TextAreaProps extends FieldFrame {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
}

export function TextArea({
  value,
  onChange,
  placeholder,
  rows = 3,
  maxLength = 2000,
  ...frame
}: TextAreaProps) {
  const { id, note, aria } = useFieldIds(frame);
  return (
    <Field {...frame} htmlFor={id} describedBy={note}>
      <textarea
        {...aria}
        id={id}
        className={cx(styles.box, styles.area)}
        value={value}
        placeholder={placeholder}
        rows={rows}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

export interface NumberFieldProps extends FieldFrame {
  value: number | null;
  /** null when empty or not a number. */
  onChange: (value: number | null) => void;
  unit?: string;
  placeholder?: string;
  /** Whole numbers only. */
  whole?: boolean;
  min?: number;
  max?: number;
  /** Decimals kept when showing a value that came from outside. */
  decimals?: number;
}

const toText = (value: number | null, decimals: number): string =>
  value === null ? '' : String(Number(value.toFixed(decimals)));

/**
 * A number typed on the phone's own keypad. Accepts a comma or a point,
 * because which one the keypad shows depends on the phone's region.
 */
export function NumberField({
  value,
  onChange,
  unit,
  placeholder,
  whole = false,
  min = 0,
  max = 100_000,
  decimals = 2,
  ...frame
}: NumberFieldProps) {
  const [text, setText] = useState(() => toText(value, decimals));
  const [problem, setProblem] = useState<string | null>(null);
  const reported = useRef(value);

  // Only take over a new value that didn't come from this field's own typing.
  useEffect(() => {
    if (value === reported.current) return;
    reported.current = value;
    setText(toText(value, decimals));
    setProblem(null);
  }, [value, decimals]);

  const type = (next: string) => {
    setText(next);
    const n = next.trim() === '' ? null : parseNumber(next);
    let error: string | null = null;
    if (n === null && next.trim() !== '' && !/^-?[.,]?$/.test(next.trim())) error = 'Type a number.';
    else if (n !== null && whole && !Number.isInteger(n)) error = 'Use a whole number.';
    else if (n !== null && n < min) error = `Can’t be less than ${min}.`;
    else if (n !== null && n > max) error = `Can’t be more than ${max}.`;
    setProblem(error);
    const out = error ? null : n;
    if (out !== reported.current) {
      reported.current = out;
      onChange(out);
    }
  };

  const error = frame.error ?? problem;
  const { id, note, aria } = useFieldIds({ ...frame, error });
  return (
    <Field {...frame} error={error} htmlFor={id} describedBy={note}>
      <div className={styles.box}>
        <input
          {...aria}
          id={id}
          type="text"
          inputMode={whole && min >= 0 ? 'numeric' : 'decimal'}
          className={cx(styles.input, 'num')}
          value={text}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="done"
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        {unit && <span className={styles.unit}>{unit}</span>}
      </div>
    </Field>
  );
}

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

/** The phone's own picker, which is the easiest to use one-handed. */
export function Select<T extends string>({
  value,
  onChange,
  options,
  ...frame
}: FieldFrame & {
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
}) {
  const { id, note, aria } = useFieldIds(frame);
  return (
    <Field {...frame} htmlFor={id} describedBy={note}>
      <select
        {...aria}
        id={id}
        className={cx(styles.box, styles.select)}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** 'YYYY-MM-DD' in and out. Empty text means no date. */
export function DateField({
  value,
  onChange,
  min,
  max,
  ...frame
}: FieldFrame & { value: string; onChange: (value: string) => void; min?: string; max?: string }) {
  const { id, note, aria } = useFieldIds(frame);
  return (
    <Field {...frame} htmlFor={id} describedBy={note}>
      <input
        {...aria}
        id={id}
        type="date"
        className={cx(styles.box, styles.native)}
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** 'HH:MM' in and out. */
export function TimeField({
  value,
  onChange,
  ...frame
}: FieldFrame & { value: string; onChange: (value: string) => void }) {
  const { id, note, aria } = useFieldIds(frame);
  return (
    <Field {...frame} htmlFor={id} describedBy={note}>
      <input
        {...aria}
        id={id}
        type="time"
        className={cx(styles.box, styles.native)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** An on/off setting. The whole row is the tap target. */
export function Switch({
  label,
  detail,
  checked,
  onChange,
  disabled = false,
}: {
  label: ReactNode;
  detail?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={cx(styles.switchRow, disabled && styles.off)}>
      <span className={styles.switchText}>
        <span>{label}</span>
        {detail && <span className={styles.switchDetail}>{detail}</span>}
      </span>
      <input
        type="checkbox"
        // A checkbox already reports whether it's on; aria-checked isn't allowed on it.
        // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props
        role="switch"
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={styles.track} aria-hidden>
        <span className={styles.thumb} />
      </span>
    </label>
  );
}

/** A tick box with a full sentence, for things the user has to confirm. */
export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.checkRow}>
      <input type="checkbox" className={styles.check} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** Minus, number, plus. For small whole numbers such as sets. */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 99,
  step = 1,
  format = String,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
}) {
  const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));
  return (
    <div className={styles.stepper} role="group" aria-label={label}>
      <button type="button" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => set(value - step)}>
        <Minus size={18} aria-hidden />
      </button>
      <output className="num" aria-live="polite">
        {format(value)}
      </output>
      <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => set(value + step)}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}

/** 0 to 10 in one row, for pain. Tapping the chosen number again clears it. */
export function ScaleField({
  label,
  value,
  onChange,
  low,
  high,
  hideLabel = false,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** What 0 and 10 mean. */
  low: string;
  high: string;
  hideLabel?: boolean;
}) {
  return (
    <fieldset className={styles.field}>
      <legend className={hideLabel ? 'sr-only' : styles.label}>{label}</legend>
      <div className={styles.scale}>
        {Array.from({ length: 11 }, (_, n) => (
          <button
            key={n}
            type="button"
            className={cx(styles.scaleItem, 'num')}
            aria-pressed={value === n}
            aria-label={`${n}${n === 0 ? `, ${low}` : n === 10 ? `, ${high}` : ''}`}
            onClick={() => onChange(value === n ? null : n)}
          >
            {n}
          </button>
        ))}
      </div>
      <div className={styles.scaleEnds} aria-hidden>
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </fieldset>
  );
}
