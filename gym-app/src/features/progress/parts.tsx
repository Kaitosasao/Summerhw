import { MUSCLE_NAMES } from '@/domain/muscles';
import type { Muscle } from '@/domain/types';
import { formatNumber } from '@/domain/units';
import { VOLUME_STATUS_TEXT, volumeStatus } from '@/domain/volume';
import { Link, RangeBar } from '@/ui';
import styles from './Progress.module.css';

type Target = { min: number; max: number } | null;

export const targetText = (t: Target): string =>
  t === null ? 'no target' : t.min === 0 ? `up to ${formatNumber(t.max, 1)}` : `${formatNumber(t.min, 1)}–${formatNumber(t.max, 1)}`;

/** One muscle: sets done, the goal range and in words how that compares. */
export function MuscleLine({ muscle, sets, target, ongoing = false }: { muscle: Muscle; sets: number; target: Target; ongoing?: boolean }) {
  const status = volumeStatus(sets, target);
  const count = formatNumber(sets, 1);
  // Halfway through a week, "3 to go" is fairer than "under target".
  const words = ongoing && status === 'under' && target ? `${formatNumber(target.min - sets, 1)} to go` : VOLUME_STATUS_TEXT[status];
  return (
    <Link to={`/progress/muscles/${muscle}`} className={styles.muscle}>
      <span className={styles.line}>
        <span className={styles.name}>{MUSCLE_NAMES[muscle]}</span>
        <span className={styles.numbers}>
          {target === null ? `${count} sets` : `${count} of ${targetText(target)}`}
          {status !== 'none' && ` · ${words}`}
        </span>
      </span>
      {target !== null && (
        <RangeBar value={sets} min={target.min} max={target.max} label={`${MUSCLE_NAMES[muscle]}: ${count} sets, goal ${targetText(target)}`} />
      )}
    </Link>
  );
}
