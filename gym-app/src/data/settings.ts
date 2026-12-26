import { defaultSettings } from '@/domain/settings';
import type { Settings } from '@/domain/types';
import { db, withDatabase } from './db';
import { settingsStore } from './stores';

/** Change one or more settings. */
export async function updateSettings(
  change: Partial<Omit<Settings, 'id'>> | ((settings: Settings) => Settings),
): Promise<Settings> {
  const saved = await withDatabase(() =>
    db.transaction('rw', db.settings, async () => {
      const before: Settings = { ...defaultSettings(), ...(await db.settings.get('app')) };
      const next = typeof change === 'function' ? change(before) : { ...before, ...change };
      await db.settings.put({ ...next, id: 'app' });
      return next;
    }),
  );
  settingsStore.set(saved);
  return saved;
}
