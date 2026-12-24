import { X } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { IconButton } from './Button';
import { cx } from './cx';
import styles from './Sheet.module.css';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Hide the title visually; it's still read out. */
  hideTitle?: boolean;
  /** 'full' fills the screen height, for searching long lists. */
  size?: 'auto' | 'full';
  /** Buttons that stay in view at the bottom. */
  footer?: ReactNode;
  /** Set to false when a stray tap outside shouldn't throw work away. */
  dismissible?: boolean;
  children: ReactNode;
}

const DRAG_TO_CLOSE = 90;

/**
 * A panel that slides up from the bottom. Uses the browser's own <dialog>, so
 * focus stays inside and everything behind it is out of reach.
 */
export function Sheet({ open, ...props }: SheetProps) {
  // Mounting only while open means every sheet starts fresh.
  return open ? <OpenSheet {...props} /> : null;
}

function OpenSheet({
  onClose,
  title,
  hideTitle = false,
  size = 'auto',
  footer,
  dismissible = true,
  children,
}: Omit<SheetProps, 'open'>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const start = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const before = document.activeElement;
    if (!el.open) el.showModal();
    // Focus the title rather than the first field, so the keyboard doesn't jump up.
    heading.current?.focus({ preventScroll: true });
    return () => {
      el.close();
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  const onPointerDown = (e: ReactPointerEvent) => {
    if (!dismissible || (e.target as Element).closest('button')) return;
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    if (start.current !== null) setOffset(Math.max(0, e.clientY - start.current));
  };
  const onPointerUp = () => {
    if (start.current === null) return;
    start.current = null;
    if (offset > DRAG_TO_CLOSE) onClose();
    else setOffset(0);
  };

  return (
    // Tapping outside closes the sheet; the keyboard way is Escape, handled by onCancel.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialog}
      className={cx(styles.dialog, size === 'full' && styles.full)}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (dismissible && e.target === dialog.current) onClose();
      }}
    >
      <div
        className={cx(styles.panel, offset > 0 && styles.dragging)}
        style={offset > 0 ? { transform: `translateY(${offset}px)` } : undefined}
      >
        <div
          className={cx(styles.head, hideTitle && styles.headSmall)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className={styles.grabber} aria-hidden />
          <h2 id={titleId} ref={heading} tabIndex={-1} className={hideTitle ? 'sr-only' : styles.title}>
            {title}
          </h2>
          {!hideTitle && (
            <IconButton label="Close" onClick={onClose} className={styles.close}>
              <X size={20} aria-hidden />
            </IconButton>
          )}
        </div>
        <div className={styles.body}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </dialog>
  );
}
