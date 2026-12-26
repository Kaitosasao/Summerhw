import { db } from '../src/data/db.ts';
import { startWorkout, updateWorkout } from '../src/data/workouts.ts';
import { navigate } from '../src/app/router.tsx';
import { sampleData, type SampleOptions } from './sampleData.ts';

/**
 * Helpers on `window.dev` while developing, for trying things out and for
 * screenshots:  await dev.seed({ months: 24, rehab: true })
 * main.tsx only loads this in development, so it's never published.
 */
const dev = {
  db,
  navigate,
  startWorkout,
  updateWorkout,
  /** Wipe everything and fill the app with made-up data. */
  async seed(options?: SampleOptions) {
    await dev.clear();
    const data = sampleData(options);
    await db.transaction('rw', db.tables, async () => {
      const { settings, ...lists } = data;
      await db.settings.put(settings);
      for (const [name, rows] of Object.entries(lists)) await db.table(name).bulkPut(rows as never[]);
    });
    return { workouts: data.workouts.length };
  },
  async clear() {
    await db.transaction('rw', db.tables, async () => {
      for (const table of db.tables) await table.clear();
    });
  },
};

declare global {
  interface Window {
    dev?: typeof dev;
  }
}

export function installDevTools(): void {
  window.dev = dev;
}
