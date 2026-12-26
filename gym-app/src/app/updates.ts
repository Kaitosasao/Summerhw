import { useSyncExternalStore } from 'react';

/**
 * New versions. The phone downloads one in the background; it only starts when
 * the user taps Update, or the next time the app is opened after being closed.
 */

let waiting: ServiceWorker | null = null;
let registration: ServiceWorkerRegistration | null = null;
let lastCheck = 0;
const listeners = new Set<() => void>();

const setWaiting = (worker: ServiceWorker | null) => {
  waiting = worker;
  listeners.forEach((l) => l());
};

const CHECK_EVERY_MS = 60 * 60 * 1000;

/** Look for a new version, at most once an hour unless asked. */
export async function checkForUpdate(force = false): Promise<void> {
  if (!registration || (!force && Date.now() - lastCheck < CHECK_EVERY_MS)) return;
  lastCheck = Date.now();
  try {
    await registration.update();
  } catch {
    // Offline. The next check will do.
  }
}

export function watchForUpdates(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      registration = reg;
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        next?.addEventListener('statechange', () => {
          // Without a controller this is the first install, not an update.
          if (next.state === 'installed' && navigator.serviceWorker.controller) setWaiting(next);
          if (next.state === 'redundant' && waiting === next) setWaiting(null);
        });
      });
      void checkForUpdate();
    })
    .catch((error) => console.error('Offline use could not be set up', error));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkForUpdate();
  });
}

/** Start the new version. Reloads the app. */
export function applyUpdate(): void {
  if (!waiting) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
    once: true,
  });
  waiting.postMessage('activate-now');
}

/** True when a new version is ready to start. */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => waiting !== null,
  );
}
