import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/feedback';
import styles from './App.module.css';

/** Shown when the database can't be opened. Nothing else would work without it. */
export function StartError({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    <main className={styles.frame} style={{ justifyContent: 'center' }}>
      <EmptyState
        title="The app can’t open its storage"
        action={
          <Button variant="primary" onClick={() => window.location.reload()}>
            Try again
          </Button>
        }
      >
        <p>Your data isn’t deleted. This usually helps: close the app fully, then open it again.</p>
        <p>It can also happen in a private window, or when your phone is out of space.</p>
        <p>
          <small>{message}</small>
        </p>
      </EmptyState>
    </main>
  );
}
