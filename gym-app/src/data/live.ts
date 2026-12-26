import { liveQuery, type Subscription } from 'dexie';
import { useSyncExternalStore } from 'react';
import { checkConnection, isConnectionLost, onReopen, withDatabase } from './db';

/** Something a component can read right away and be told about changes to. */
export interface Readable<T> {
  /** The latest value, or undefined while it hasn't loaded yet. */
  get: () => T | undefined;
  subscribe: (listener: () => void) => () => void;
}

const running = new Set<Live<unknown>>();
const RETRY_MS = [250, 1000, 3000, 10_000];

/**
 * One shared copy of a database query that stays up to date. The first screen
 * that needs it starts it; after that every screen reads it instantly, so
 * switching tabs never flashes a loading state.
 */
export class Live<T> implements Readable<T> {
  private value: T | undefined;
  private failure: unknown = null;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private subscription: Subscription | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly query: () => Promise<T>;

  constructor(query: () => Promise<T>) {
    this.query = query;
  }

  readonly get = (): T | undefined => this.value;

  /** The last error, if the newest attempt to read failed. */
  readonly error = (): unknown => this.failure;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.start();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  start(): void {
    if (this.subscription) return;
    running.add(this as Live<unknown>);
    this.subscription = liveQuery(this.query).subscribe({
      next: (value) => {
        this.failures = 0;
        this.failure = null;
        this.set(value);
      },
      error: (error) => {
        console.error('Reading the database failed', error);
        this.failure = error;
        this.listeners.forEach((l) => l());
        const wait = RETRY_MS[Math.min(this.failures, RETRY_MS.length - 1)];
        this.failures += 1;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.recover(error), wait);
      },
    });
  }

  private async recover(error: unknown): Promise<void> {
    if (isConnectionLost(error)) {
      // If this fails too, the restart below reports it and waits a bit longer.
      await checkConnection().catch(() => undefined);
    }
    this.restart();
  }

  /** Read again from scratch, for example after the database was reopened. */
  restart(): void {
    if (!this.subscription) return;
    clearTimeout(this.timer);
    this.subscription.unsubscribe();
    this.subscription = null;
    this.start();
  }

  /**
   * Show a value that was just saved without waiting for the read that
   * follows. Only call this after the write succeeded.
   */
  set(value: T): void {
    if (value === this.value) return;
    this.value = value;
    this.listeners.forEach((l) => l());
  }

  /** Resolves with the value once it's there. Rejects if the first read fails. */
  load(): Promise<T> {
    if (this.value !== undefined) return Promise.resolve(this.value);
    return new Promise((resolve, reject) => {
      const stop = this.subscribe(() => {
        if (this.value !== undefined) {
          stop();
          resolve(this.value);
        } else if (this.failure !== null) {
          stop();
          reject(this.failure);
        }
      });
    });
  }

  /** Read straight from the database, past the shared copy. */
  fresh(): Promise<T> {
    return withDatabase(this.query);
  }
}

onReopen(() => running.forEach((l) => l.restart()));

type Values<S extends readonly Readable<unknown>[]> = {
  [K in keyof S]: S[K] extends Readable<infer T> ? T : never;
};

/** A value worked out from others. Recalculated only when one of them changes. */
export function combine<const S extends readonly Readable<unknown>[], T>(
  sources: S,
  work: (...values: Values<S>) => T,
): Readable<T> {
  let inputs: unknown[] | null = null;
  let result: T | undefined;
  return {
    get: () => {
      const next = sources.map((s) => s.get());
      if (next.some((v) => v === undefined)) return undefined;
      if (!inputs || next.some((v, i) => v !== (inputs as unknown[])[i])) {
        inputs = next;
        result = work(...(next as Values<S>));
      }
      return result;
    },
    subscribe: (listener) => {
      const stops = sources.map((s) => s.subscribe(listener));
      return () => stops.forEach((stop) => stop());
    },
  };
}

/** Latest value, or undefined while it loads. */
export function useLive<T>(source: Readable<T>): T | undefined {
  return useSyncExternalStore(source.subscribe, source.get);
}

/** For data that's loaded before the first screen is shown. */
export function useLoaded<T>(source: Readable<T>): T {
  const value = useLive(source);
  if (value === undefined) throw new Error('Data was used before the app finished loading.');
  return value;
}

/** The same outside React. */
export function snapshot<T>(source: Readable<T>): T {
  const value = source.get();
  if (value === undefined) throw new Error('Data was used before the app finished loading.');
  return value;
}
