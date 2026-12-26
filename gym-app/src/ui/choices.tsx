import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './choices.module.css';

export interface Choice<T extends string | number> {
  value: T;
  label: ReactNode;
  /** Read out instead of the label when the label is an icon or a short code. */
  name?: string;
}

/** Two to four options side by side, one always chosen. */
export function Segmented<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly Choice<T>[];
}) {
  return (
    <div className={styles.segmented} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          aria-label={o.name}
          className={styles.segment}
          onClick={() => {
            if (o.value !== value) onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Pills. Scrolls sideways when there are many, or wraps with `wrap`. */
export function Chips<T extends string | number>({
  label,
  options,
  isOn,
  onToggle,
  wrap = false,
}: {
  label: string;
  options: readonly Choice<T>[];
  isOn: (value: T) => boolean;
  onToggle: (value: T) => void;
  wrap?: boolean;
}) {
  return (
    <div className={cx(styles.chips, wrap && styles.wrap)} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={isOn(o.value)}
          aria-label={o.name}
          className={styles.chip}
          onClick={() => onToggle(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Large options with an explanation, one chosen. For goals and set-up steps. */
export function OptionCards<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T | null;
  onChange: (value: T) => void;
  options: readonly { value: T; title: string; detail?: string; icon?: ReactNode }[];
}) {
  return (
    <div className={styles.cards} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          className={styles.optionCard}
          onClick={() => onChange(o.value)}
        >
          {o.icon && <span className={styles.optionIcon}>{o.icon}</span>}
          <span className={styles.optionText}>
            <span className={styles.optionTitle}>{o.title}</span>
            {o.detail && <span className={styles.optionDetail}>{o.detail}</span>}
          </span>
          <span className={styles.radio} aria-hidden />
        </button>
      ))}
    </div>
  );
}
