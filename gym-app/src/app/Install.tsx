import { useState, type ReactNode } from 'react';
import { APP_NAME } from '@/config';
import { Button } from '@/ui/Button';
import { WeekBarbell } from '@/ui/Barbell';
import styles from './Install.module.css';
import { iosVersion } from './device';

const SKIPPED = 'use-in-browser';

/**
 * On an iPhone the app belongs on the Home Screen. Safari keeps separate data
 * for it, so anything logged in a normal tab would be left behind. That's why
 * this comes first.
 */
export function InstallGate({ children }: { children: ReactNode }) {
  const [skipped, setSkipped] = useState(() => {
    try {
      return sessionStorage.getItem(SKIPPED) === 'yes';
    } catch {
      return false;
    }
  });
  if (skipped) return children;

  const skip = () => {
    try {
      sessionStorage.setItem(SKIPPED, 'yes');
    } catch {
      // Then the question simply comes back next time.
    }
    setSkipped(true);
  };

  return (
    <main className={styles.page}>
      <div className={styles.art}>
        <WeekBarbell done={4} planned={4} />
      </div>
      <h1 className={`display ${styles.title}`}>Put {APP_NAME} on your Home Screen</h1>
      <p className={styles.intro}>
        It then opens like any other app, works without internet, and keeps your workouts on this phone.
      </p>
      <ol className={styles.steps}>
        {installSteps().map((step, i) => (
          <li key={i}>
            <span className={`display ${styles.number}`} aria-hidden>
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className={styles.note}>
        Do this before you log anything. What you type here in the browser doesn’t move to the app on your
        Home Screen.
      </p>
      <Button variant="quiet" full onClick={skip}>
        Just looking? Continue in the browser
      </Button>
    </main>
  );
}

/** Where the button is depends on the version of iOS. */
export function installSteps(version: number | null = iosVersion()): ReactNode[] {
  const share: ReactNode[] =
    version !== null && version >= 27
      ? [
          <>
            Tap the <b>page button</b> at the left of the address bar.
          </>,
          <>
            Tap <b>Share</b>.
          </>,
        ]
      : version === 26
        ? [
            <>
              Tap the <b>three dots</b> next to the address bar.
            </>,
            <>
              Tap <b>Share</b>.
            </>,
          ]
        : [
            <>
              Tap the <b>Share button</b>, the square with an arrow.
            </>,
          ];
  const other = /CriOS|FxiOS|EdgiOS|DuckDuckGo/.test(navigator.userAgent);
  return [
    ...(other
      ? [
          <>
            Open this page in <b>Safari</b>. It works best there.
          </>,
        ]
      : []),
    ...share,
    <>
      Scroll down and tap <b>Add to Home Screen</b>. Not there? Tap <b>Edit Actions</b> at the bottom of the
      list first.
    </>,
    <>
      Leave <b>Open as Web App</b> on and tap <b>Add</b>. Then open {APP_NAME} from your Home Screen.
    </>,
  ];
}
