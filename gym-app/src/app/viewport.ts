import { isAppleTouch } from './device';

/**
 * Two things an iPhone doesn't do for web apps by itself: keep the layout above
 * the keyboard, and follow the text size chosen in the phone's settings.
 */

const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), textarea';

/** Sets --keyboard to the height of the keyboard and marks the page while it's up. */
export function watchKeyboard(): void {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  let shown = 0;

  const update = () => {
    const typing = document.activeElement?.matches(TYPING) === true;
    const covered = Math.round(window.innerHeight - view.height);
    // Zooming in also shrinks the visible part; that isn't a keyboard.
    const height = typing && view.scale < 1.05 && covered > 100 ? covered : 0;
    if (height === shown) return;
    shown = height;
    root.style.setProperty('--keyboard', `${height}px`);
    root.toggleAttribute('data-keyboard', height > 0);
    if (height > 0) {
      requestAnimationFrame(() => {
        window.scrollTo(0, 0);
        document.activeElement?.scrollIntoView({ block: 'nearest' });
      });
    }
  };
  view.addEventListener('resize', update);
  document.addEventListener('focusin', update);
  document.addEventListener('focusout', () => {
    // iPhone can leave the page shifted up after the keyboard closes.
    setTimeout(() => {
      update();
      if (document.activeElement?.matches(TYPING) !== true) window.scrollTo(0, 0);
    }, 60);
  });
}

const SMALLEST = 15;
const LARGEST = 25;

/** Text follows the phone's text size, within what the layout can hold. */
export function followTextSize(): void {
  if (!isAppleTouch) return;
  const measure = () => {
    const probe = document.createElement('span');
    probe.style.font = '-apple-system-body';
    document.body.append(probe);
    const size = Number.parseFloat(getComputedStyle(probe).fontSize);
    probe.remove();
    if (!Number.isFinite(size)) return;
    document.documentElement.style.fontSize = `${Math.min(LARGEST, Math.max(SMALLEST, size))}px`;
  };
  measure();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') measure();
  });
}
