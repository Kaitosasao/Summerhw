import { ChevronLeft } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { goBack, useLocation } from '@/app/router';
import { cx } from './cx';
import styles from './Screen.module.css';

export interface ScreenProps {
  title: string;
  /**
   * Where "back" goes if there's no earlier screen. Leave it out on the main
   * tabs, which have no back button and show a large title instead.
   */
  back?: string;
  /** Buttons at the right of the top bar. */
  actions?: ReactNode;
  /** Small line above a large title, for example the date. */
  overline?: ReactNode;
  /** Stays in view below the scrolling content, for example a save button. */
  footer?: ReactNode;
  /** Replaces the title in the top bar. */
  heading?: ReactNode;
  children: ReactNode;
}

/** Scroll positions by visit, so going back lands where you left off. */
const positions = new Map<string, number>();

/**
 * Puts the scroll position back after content has loaded. Gives up as soon as
 * the user scrolls, or after a second.
 */
function useScrollMemory(ref: RefObject<HTMLElement | null>, key: string): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wanted = positions.get(key) ?? 0;
    let restoring = wanted > 0;
    const place = () => {
      if (!restoring) return;
      el.scrollTop = wanted;
      if (Math.abs(el.scrollTop - wanted) < 2) restoring = false;
    };
    place();
    const watcher = new ResizeObserver(place);
    if (restoring && el.firstElementChild) watcher.observe(el.firstElementChild);
    const stop = () => {
      restoring = false;
    };
    const timer = window.setTimeout(stop, 1000);
    const remember = () => {
      if (!restoring) positions.set(key, el.scrollTop);
    };
    el.addEventListener('touchstart', stop, { passive: true });
    el.addEventListener('wheel', stop, { passive: true });
    el.addEventListener('scroll', remember, { passive: true });
    return () => {
      watcher.disconnect();
      window.clearTimeout(timer);
      el.removeEventListener('touchstart', stop);
      el.removeEventListener('wheel', stop);
      el.removeEventListener('scroll', remember);
    };
  }, [ref, key]);
}

/** Every screen: a top bar, a scrolling middle, and an optional footer. */
export function Screen({ title, back, actions, overline, footer, heading, children }: ScreenProps) {
  const main = useRef<HTMLElement>(null);
  const largeTitle = useRef<HTMLHeadingElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const { key, path } = useLocation();
  const isRoot = back === undefined && heading === undefined;
  useScrollMemory(main, `${key}${path}`);

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    const el = main.current;
    if (!el) return;
    const check = () => {
      const edge = largeTitle.current ? largeTitle.current.offsetTop + largeTitle.current.offsetHeight - 6 : 2;
      setScrolled(el.scrollTop > edge);
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    return () => el.removeEventListener('scroll', check);
  }, []);

  const toTop = () => main.current?.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <>
      <header className={cx(styles.bar, scrolled && styles.scrolled, isRoot && styles.root)}>
        <div className={styles.start}>
          {back !== undefined && (
            <button type="button" className={styles.back} aria-label="Back" onClick={() => goBack(back)}>
              <ChevronLeft size={26} strokeWidth={2.25} aria-hidden />
            </button>
          )}
        </div>
        {/* Tapping the bar scrolls up, like the status bar does in other apps. */}
        <div className={styles.middle} onClick={toTop} role="presentation">
          {heading ??
            (isRoot ? (
              <span className={styles.small} aria-hidden>
                {title}
              </span>
            ) : (
              <h1 className={styles.title}>{title}</h1>
            ))}
        </div>
        <div className={styles.end}>{actions}</div>
      </header>
      <main ref={main} className={styles.scroll}>
        <div className={styles.content}>
          {isRoot && (
            <div className={styles.large}>
              {overline && <p className={styles.overline}>{overline}</p>}
              <h1 ref={largeTitle} className={cx('display', styles.largeTitle)}>
                {title}
              </h1>
            </div>
          )}
          {children}
        </div>
      </main>
      {footer && <div className={styles.footer}>{footer}</div>}
    </>
  );
}
