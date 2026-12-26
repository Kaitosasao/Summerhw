import { CircleCheck, Info, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './feedback.module.css';

/** An empty screen is an invitation: say what goes here and offer the first step. */
export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      {icon && <div className={styles.emptyIcon}>{icon}</div>}
      <h2 className={styles.emptyTitle}>{title}</h2>
      {children && <div className={styles.emptyText}>{children}</div>}
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

export type NoticeTone = 'info' | 'good' | 'caution' | 'stop';

const NOTICE_ICONS = {
  info: Info,
  good: CircleCheck,
  caution: TriangleAlert,
  stop: OctagonAlert,
} as const;

/** A coloured message. The icon carries the tone too, so it never rests on colour alone. */
export function Notice({
  tone = 'info',
  title,
  children,
  action,
}: {
  tone?: NoticeTone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const Icon = NOTICE_ICONS[tone];
  return (
    <div className={cx(styles.notice, styles[tone])} role={tone === 'stop' ? 'alert' : undefined}>
      <Icon className={styles.noticeIcon} size={20} aria-hidden />
      <div className={styles.noticeBody}>
        {title && <p className={styles.noticeTitle}>{title}</p>}
        {children && <div className={styles.noticeText}>{children}</div>}
        {action && <div className={styles.noticeAction}>{action}</div>}
      </div>
    </div>
  );
}

/** One number with its name. Put two to four in a StatRow. */
export function Stat({
  label,
  value,
  unit,
  note,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
}) {
  return (
    <div className={styles.stat}>
      <dt className={styles.statLabel}>{label}</dt>
      <dd className={cx(styles.statValue, 'display')}>
        {value}
        {unit && <span className={styles.statUnit}> {unit}</span>}
      </dd>
      {note && <dd className={styles.statNote}>{note}</dd>}
    </div>
  );
}

export function StatRow({ children }: { children: ReactNode }) {
  return <dl className={styles.stats}>{children}</dl>;
}

/**
 * Sets done against a target range. The marks show where the range starts and
 * ends; the colour only repeats what the text next to it should already say.
 */
export function RangeBar({
  value,
  min,
  max,
  label,
}: {
  value: number;
  min: number;
  max: number;
  /** Read out, e.g. "Chest: 8 of 10 to 20 sets". */
  label: string;
}) {
  const scale = Math.max(max * 1.15, value, 1);
  const at = (n: number) => `${Math.min(100, (n / scale) * 100)}%`;
  const state = value < min - 0.25 ? 'under' : value > max + 0.25 ? 'over' : 'in';
  return (
    <div className={styles.range} role="img" aria-label={label}>
      <div className={styles.rangeZone} style={{ left: at(min), right: `calc(100% - ${at(max)})` }} />
      <div className={cx(styles.rangeFill, styles[`range-${state}`])} style={{ width: at(value) }} />
      {min > 0 && <div className={styles.rangeMark} style={{ left: at(min) }} />}
    </div>
  );
}

/** Plain progress from 0 to 1. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      className={styles.progress}
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div style={{ width: `${percent}%` }} />
    </div>
  );
}

/** A small label with a tone, for example "On target". */
export function Tag({ tone = 'plain', children }: { tone?: 'plain' | NoticeTone; children: ReactNode }) {
  return <span className={cx(styles.tag, styles[`tag-${tone}`])}>{children}</span>;
}
