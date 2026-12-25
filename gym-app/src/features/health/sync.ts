import { loadWorkoutHearts, saveGoogleDays, saveGoogleWeights, saveWorkoutHeart, type DayValues } from '@/data/health';
import { settingsStore, workoutsStore } from '@/data/stores';
import { updateSettings } from '@/data/settings';
import { addDays, dayKey, timestampAt } from '@/domain/dates';
import { parseHeart, parseHrv, parseRestingHr, parseSleep, parseWeights } from '@/domain/googleHealth';
import type { DayKey, Workout, WorkoutHeart } from '@/domain/types';
import { currentToken, forgetToken } from './signIn';

const BASE = 'https://health.googleapis.com/v4/users/me/dataTypes';
const FIRST_SYNC_DAYS = 90;
/** Data can arrive days late, so look back a bit every time. */
const OVERLAP_DAYS = 5;
const HEART_DAYS = 30;
const HOUR = 3_600_000;

export class SignInNeeded extends Error {
  constructor() {
    super('Sign in with Google again to get new data.');
  }
}

async function getPage(url: string, token: string): Promise<{ dataPoints?: unknown[]; nextPageToken?: string }> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000), cache: 'no-store', referrerPolicy: 'no-referrer' });
  } catch {
    throw new Error('Couldn’t reach Google. Check your internet connection.');
  }
  if (response.ok) return (await response.json()) as { dataPoints?: unknown[]; nextPageToken?: string };
  if (response.status === 401) {
    forgetToken();
    throw new SignInNeeded();
  }
  if (response.status === 403) {
    const body = (await response.text().catch(() => '')).slice(0, 5000);
    throw new Error(
      /SERVICE_DISABLED|has not been used|is disabled/i.test(body)
        ? 'The Google Health API is still off in your Google project (step 2). After turning it on, wait a few minutes.'
        : 'Google says no to this data. Connect again and tick every box Google shows.',
    );
  }
  if (response.status === 429) throw new Error('Google asks to slow down. Try again in a few minutes.');
  if (response.status >= 500) throw new Error('Google Health has a problem right now. Try again later.');
  throw new Error(`Google Health didn’t accept the request (${response.status}).`);
}

async function readAll(type: string, filter: string, token: string, pageSize?: number): Promise<unknown[]> {
  const points: unknown[] = [];
  let page: string | undefined;
  // A limit, so a mistake on either side can't go on forever.
  for (let i = 0; i < 40; i += 1) {
    const query = new URLSearchParams({ filter });
    if (pageSize) query.set('pageSize', String(pageSize));
    if (page) query.set('pageToken', page);
    const answer = await getPage(`${BASE}/${type}/dataPoints:reconcile?${query}`, token);
    points.push(...(answer.dataPoints ?? []));
    page = answer.nextPageToken || undefined;
    if (!page) break;
  }
  return points;
}

/** Workouts whose heart rate is missing, or was fetched so soon that part of it may have come later. */
export function workoutsNeedingHeart(workouts: readonly Workout[], hearts: ReadonlyMap<string, WorkoutHeart>, now: number): Workout[] {
  return workouts.filter((w) => {
    if (w.endedAt === null || w.endedAt <= w.startedAt || w.startedAt < now - HEART_DAYS * 24 * HOUR) return false;
    const heart = hearts.get(w.id);
    return !heart || heart.updatedAt < w.endedAt + 12 * HOUR;
  });
}

export interface SyncResult {
  days: number;
  workouts: number;
  /** Kinds of data that failed while others worked. */
  problems: string[];
}

export async function syncHealth(today: DayKey = dayKey()): Promise<SyncResult> {
  const token = currentToken();
  if (!token) throw new SignInNeeded();
  const { lastHealthSyncAt } = settingsStore.get() ?? { lastHealthSyncAt: null };
  const oldest = addDays(today, -FIRST_SYNC_DAYS);
  const recent = lastHealthSyncAt ? addDays(dayKey(lastHealthSyncAt), -OVERLAP_DAYS) : oldest;
  const from = recent > oldest ? recent : oldest;
  const to = addDays(today, 1);
  const iso = (t: number) => new Date(t).toISOString();
  const between = (field: string, a: string, b: string) => `${field} >= "${a}" AND ${field} < "${b}"`;

  const [resting, hrv, sleep, weight] = await Promise.allSettled([
    readAll('daily-resting-heart-rate', between('daily_resting_heart_rate.date', from, to), token).then(parseRestingHr),
    readAll('daily-heart-rate-variability', between('daily_heart_rate_variability.date', from, to), token).then(parseHrv),
    readAll('sleep', between('sleep.interval.civil_end_time', from, to), token, 25).then(parseSleep),
    readAll('weight', between('weight.sample_time.physical_time', iso(timestampAt(from, '00:00')), iso(timestampAt(to, '00:00'))), token).then(parseWeights),
  ]);
  const results = [resting, hrv, sleep, weight];
  const failed = results.filter((r) => r.status === 'rejected').map((r) => (r as PromiseRejectedResult).reason as Error);
  const expired = failed.find((e) => e instanceof SignInNeeded);
  if (expired) throw expired;
  if (failed.length === results.length) throw failed[0] as Error;

  const days = new Map<DayKey, DayValues>();
  const add = (r: PromiseSettledResult<Map<DayKey, number>>, key: keyof DayValues) => {
    if (r.status === 'fulfilled') for (const [day, value] of r.value) days.set(day, { ...days.get(day), [key]: value });
  };
  add(resting, 'restingHr');
  add(hrv, 'hrvMs');
  add(sleep, 'sleepMin');
  await saveGoogleDays(days);
  if (weight.status === 'fulfilled') await saveGoogleWeights(weight.value);

  const problems = failed.map((e) => e.message);
  let done = 0;
  const waiting = workoutsNeedingHeart(await workoutsStore.load(), await loadWorkoutHearts(), Date.now());
  for (const w of waiting) {
    try {
      const samples = parseHeart(
        await readAll('heart-rate', between('heart_rate.sample_time.physical_time', iso(w.startedAt - 2 * 60_000), iso((w.endedAt as number) + 3 * 60_000)), token, 10_000),
      );
      if (await saveWorkoutHeart(w.id, samples)) done += 1;
    } catch (error) {
      problems.push(error instanceof Error ? error.message : 'Heart rate couldn’t be read.');
      break;
    }
  }
  // If something failed, the same days are asked for again next time.
  if (failed.length === 0) await updateSettings({ lastHealthSyncAt: Date.now() });
  return { days: days.size, workouts: done, problems: [...new Set(problems)] };
}
