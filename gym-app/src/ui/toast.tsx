import { CircleAlert } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './toast.module.css';

export interface ToastOptions {
  tone?: 'plain' | 'error';
  /** For example Undo. */
  action?: { label: string; run: () => void };
  icon?: ReactNode;
  /** Milliseconds on screen. */
  duration?: number;
}

interface Toast extends ToastOptions {
  id: number;
  message: ReactNode;
}

let shown: Toast | null = null;
let nextId = 1;
let timer = 0;
const listeners = new Set<() => void>();
const show = (next: Toast | null) => {
  shown = next;
  listeners.forEach((l) => l());
};

/** A short message at the bottom. A new one replaces the old one. */
export function toast(message: ReactNode, options: ToastOptions = {}): void {
  const id = nextId++;
  window.clearTimeout(timer);
  show({ ...options, id, message });
  const duration = options.duration ?? (options.action || options.tone === 'error' ? 6000 : 2800);
  timer = window.setTimeout(() => {
    if (shown?.id === id) show(null);
  }, duration);
}

export function dismissToast(): void {
  window.clearTimeout(timer);
  show(null);
}

/**
 * Runs something that saves data and tells the user if it fails. Returns
 * undefined on failure so callers can stop.
 */
export async function attempt<T>(what: string, run: () => Promise<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch (error) {
    console.error(what, error);
    toast(`${what} ${describeError(error)}`, { tone: 'error', duration: 9000 });
    return undefined;
  }
}

/** Plain words for the errors a phone's storage can throw. */
export function describeError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  const text = error instanceof Error ? error.message : String(error);
  if (/quota/i.test(name) || /quota/i.test(text)) {
    return 'Your phone is out of space for this app. Free up some storage and try again.';
  }
  if (/connection to indexed database|database.*clos|InvalidState/i.test(`${name} ${text}`)) {
    return 'The phone closed the app’s storage. Close the app fully and open it again.';
  }
  return text ? `(${text})` : 'Please try again.';
}

/** Rendered once, at the top of the app. */
export function ToastHost() {
  const current = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => shown,
  );
  const host = useRef<HTMLDivElement>(null);

  // Re-opening the popover lifts it above any sheet opened in the meantime.
  useEffect(() => {
    const el = host.current;
    if (!el || typeof el.showPopover !== 'function') return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (current) el.showPopover();
  }, [current]);

  return (
    <div ref={host} popover="manual" className={styles.host}>
      <div role={current?.tone === 'error' ? 'alert' : 'status'} aria-live="polite">
        {current && (
          <div key={current.id} className={cx(styles.toast, current.tone === 'error' && styles.error)}>
            {current.icon ?? (current.tone === 'error' && <CircleAlert size={20} aria-hidden />)}
            <span className={styles.message}>{current.message}</span>
            {current.action && (
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  const { action } = current;
                  dismissToast();
                  action?.run();
                }}
              >
                {current.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
