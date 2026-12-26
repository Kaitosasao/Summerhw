import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from '@/app/router';
import { cx } from './cx';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'dangerFill';

interface Look {
  variant?: ButtonVariant;
  size?: 's' | 'm' | 'l';
  /** Stretch to the full width. */
  full?: boolean;
  icon?: ReactNode;
}

const look = ({ variant = 'secondary', size = 'm', full }: Look, className?: string) =>
  cx(styles.button, styles[variant], styles[size], full && styles.full, className);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, Look {
  /** Shows a spinner and ignores taps. */
  busy?: boolean;
}

export function Button({
  variant,
  size,
  full,
  icon,
  busy = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={look({ variant, size, full }, className)}
    >
      {busy ? <LoaderCircle className={styles.spin} size={18} aria-hidden /> : icon}
      {children !== undefined && <span className={styles.label}>{children}</span>}
    </button>
  );
}

export interface LinkButtonProps extends Look {
  to: string;
  children: ReactNode;
  className?: string;
}

/** Looks like a button, goes to another screen. */
export function LinkButton({ to, variant, size, full, icon, className, children }: LinkButtonProps) {
  return (
    <Link to={to} className={look({ variant, size, full }, className)}>
      {icon}
      <span className={styles.label}>{children}</span>
    </Link>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Read out by VoiceOver; the icon alone says nothing. */
  label: string;
  children: ReactNode;
  tone?: 'plain' | 'well' | 'stop';
}

export function IconButton({
  label,
  tone = 'plain',
  className,
  children,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      className={cx(styles.icon, styles[`icon-${tone}`], className)}
    >
      {children}
    </button>
  );
}

export function IconLink({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <Link to={to} aria-label={label} className={cx(styles.icon, styles['icon-plain'])}>
      {children}
    </Link>
  );
}
