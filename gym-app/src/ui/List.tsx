import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from '@/app/router';
import { cx } from './cx';
import styles from './List.module.css';

export function Card({
  children,
  className,
  flush = false,
}: {
  children: ReactNode;
  className?: string;
  /** No inner padding, for lists and images. */
  flush?: boolean;
}) {
  return <div className={cx(styles.card, !flush && styles.padded, className)}>{children}</div>;
}

export function Section({
  title,
  action,
  hint,
  children,
}: {
  title?: string;
  /** Usually a small link or button. */
  action?: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      {(title || action) && (
        <div className={styles.sectionHead}>
          {title && <h2 className={styles.sectionTitle}>{title}</h2>}
          {action}
        </div>
      )}
      {children}
      {hint && <p className={styles.sectionHint}>{hint}</p>}
    </section>
  );
}

/** A text link that sits in a section heading. */
export function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className={styles.sectionLink}>
      {children}
    </Link>
  );
}

/** Rows in one card, separated by hairlines. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cx(styles.card, styles.list, className)}>{children}</ul>;
}

export interface RowProps {
  title: ReactNode;
  /** Second line. */
  detail?: ReactNode;
  /** Text at the right. */
  value?: ReactNode;
  icon?: ReactNode;
  to?: string;
  onClick?: () => void;
  /** Extra control at the right, outside the tap area of the row. */
  trailing?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  /** Marks the chosen row in a list of options. */
  selected?: boolean;
  /** Hide the arrow on rows that go somewhere. */
  noChevron?: boolean;
}

export function Row({
  title,
  detail,
  value,
  icon,
  to,
  onClick,
  trailing,
  danger,
  disabled,
  selected,
  noChevron,
}: RowProps) {
  const body = (
    <>
      {icon && <span className={styles.icon}>{icon}</span>}
      <span className={styles.text}>
        <span className={cx(styles.title, danger && styles.danger)}>{title}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
      {value !== undefined && value !== null && <span className={cx(styles.value, 'num')}>{value}</span>}
      {to && !noChevron && <ChevronRight className={styles.chevron} size={18} aria-hidden />}
    </>
  );
  return (
    <li className={styles.item}>
      {to ? (
        <Link to={to} className={cx(styles.row, styles.tappable)}>
          {body}
        </Link>
      ) : onClick ? (
        <button
          type="button"
          className={cx(styles.row, styles.tappable)}
          onClick={onClick}
          disabled={disabled}
          aria-pressed={selected}
        >
          {body}
        </button>
      ) : (
        <div className={styles.row}>{body}</div>
      )}
      {trailing && <div className={styles.trailing}>{trailing}</div>}
    </li>
  );
}
