import { defaultSettings } from '@/domain/settings';
import { checkConnection, db, withDatabase } from './db';
import { bootStores } from './stores';

/** Open the database and load what every screen needs. Throws if that fails. */
export async function openData(): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.settings, async () => {
      if ((await db.settings.get('app')) === undefined) {
        await db.settings.put(defaultSettings(navigator.language));
      }
    }),
  );
  await Promise.all(bootStores.map((store) => store.load()));
}

/**
 * Ask the phone to keep the data even when it runs low on space. Resolves to
 * whether it agreed, or null if the browser can't say.
 */
export async function askToKeepData(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return null;
  }
}

/** Make sure the database still answers whenever the app comes back into view. */
export function watchConnection(): () => void {
  const check = () => {
    if (document.visibilityState !== 'visible') return;
    checkConnection().catch((error) => console.error('The database did not reopen', error));
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  return () => {
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('pageshow', check);
  };
}
