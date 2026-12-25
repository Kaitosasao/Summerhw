import { ChevronDown, Delete, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { IconButton } from '@/ui/Button';
import { cx } from '@/ui/cx';
import styles from './Pad.module.css';

export interface PadProps {
  /** "Weight, set 2" */
  title: string;
  /** Allow a decimal point. */
  point: boolean;
  /** "2.5 kg": how much plus and minus change. */
  stepLabel: string;
  onKey: (key: string) => void;
  onStep: (direction: 1 | -1) => void;
  nextLabel: string;
  /** The next button finishes the set instead of moving on. */
  finishes: boolean;
  onNext: () => void;
  onClose: () => void;
  /** A key in the corner when there's no decimal point, or an extra one. */
  corner?: { label: string; name: string; onPress: () => void } | null;
  /** Plates or effort, above the keys. */
  children?: ReactNode;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * The app's own number pad. Bigger than the phone's, doesn't cover the set,
 * and has the buttons that matter in a gym.
 */
export function Pad(props: PadProps) {
  const { title, point, stepLabel, onKey, onStep, nextLabel, finishes, onNext, onClose, corner, children } = props;
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select, dialog')) return;
      const p = latest.current;
      if (/^\d$/.test(e.key)) p.onKey(e.key);
      else if (e.key === '.' || e.key === ',') p.onKey('.');
      else if (e.key === 'Backspace') p.onKey('back');
      else if (e.key === 'ArrowUp') p.onStep(1);
      else if (e.key === 'ArrowDown') p.onStep(-1);
      else if (e.key === 'Escape') p.onClose();
      // Enter on a focused button presses that button instead.
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) p.onNext();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  return (
    <div className={styles.pad} role="group" aria-label={title}>
      <div className={styles.top}>
        <div className={styles.extra}>{children}</div>
        <IconButton label="Hide number pad" onClick={onClose}>
          <ChevronDown size={24} aria-hidden />
        </IconButton>
      </div>
      <div className={styles.keys}>
        {DIGITS.map((d) => (
          <button key={d} type="button" className={styles.key} onClick={() => onKey(d)}>
            {d}
          </button>
        ))}
        {corner ? (
          <button type="button" className={cx(styles.key, styles.word)} aria-label={corner.name} onClick={corner.onPress}>
            {corner.label}
          </button>
        ) : (
          <button
            type="button"
            className={styles.key}
            disabled={!point}
            aria-label="Decimal point"
            onClick={() => onKey('.')}
          >
            {point ? '.' : ''}
          </button>
        )}
        <button type="button" className={styles.key} onClick={() => onKey('0')}>
          0
        </button>
        <button type="button" className={styles.key} aria-label="Delete" onClick={() => onKey('back')}>
          <Delete size={24} aria-hidden />
        </button>
      </div>
      <div className={styles.side}>
        <button type="button" className={styles.step} aria-label={`Add ${stepLabel}`} onClick={() => onStep(1)}>
          <Plus size={20} aria-hidden />
          <span>{stepLabel}</span>
        </button>
        <button type="button" className={styles.step} aria-label={`Take off ${stepLabel}`} onClick={() => onStep(-1)}>
          <Minus size={20} aria-hidden />
          <span>{stepLabel}</span>
        </button>
        <button type="button" className={cx(styles.next, finishes && styles.finish)} onClick={onNext}>
          {nextLabel}
        </button>
      </div>
    </div>
  );
}
