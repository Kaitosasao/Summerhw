import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { APP_NAME, BACKUP_FORMAT } from '@/config';
import { dayKey } from '@/domain/dates';
import { defaultSettings } from '@/domain/settings';
import type { Photo, PhotoData, Settings, Workout } from '@/domain/types';
import { db, TABLE_NAMES, withDatabase, type TableName } from './db';
import { settingsStore } from './stores';

/**
 * Backups. Without photos it's one JSON file; with photos it's a ZIP with the
 * same JSON plus the pictures. Restoring replaces everything on the phone in
 * one go, or changes nothing at all if anything is wrong with the file.
 */

const APP_ID = 'gym-app';
const PHOTO_TABLES: readonly TableName[] = ['photos', 'photoData'];

type Row = Record<string, unknown>;
type Tables = Partial<Record<TableName, Row[]>>;

interface BackupFile {
  app: typeof APP_ID;
  format: number;
  createdAt: number;
  tables: Tables;
}

export interface Backup {
  createdAt: number;
  tables: Tables;
  /** Without photos in the file, the ones on the phone are left alone. */
  hasPhotos: boolean;
  workouts: number;
  photos: number;
  measurements: number;
}

export async function makeBackup(withPhotos: boolean): Promise<File> {
  const createdAt = Date.now();
  const names = TABLE_NAMES.filter((n) => withPhotos || !PHOTO_TABLES.includes(n));
  const tables = await withDatabase(() =>
    db.transaction('r', names.map((n) => db.table(n)), async () => {
      const all: Tables = {};
      for (const name of names) all[name] = (await db.table(name).toArray()) as Row[];
      return all;
    }),
  );
  const base = `${APP_NAME} backup ${dayKey(createdAt)}`;
  const write = (t: Tables) =>
    JSON.stringify({ app: APP_ID, format: BACKUP_FORMAT, createdAt, tables: t } satisfies BackupFile);
  if (!withPhotos) return new File([write(tables)], `${base}.json`, { type: 'application/json' });

  const files: Zippable = {};
  for (const photo of (tables.photos ?? []) as unknown as Photo[]) {
    files[`thumbs/${photo.id}`] = [new Uint8Array(photo.thumb), { level: 0 }];
  }
  for (const data of (tables.photoData ?? []) as unknown as PhotoData[]) {
    files[`photos/${data.id}`] = [new Uint8Array(data.bytes), { level: 0 }];
  }
  files['backup.json'] = strToU8(
    write({
      ...tables,
      photos: (tables.photos ?? []).map(({ thumb: _thumb, ...rest }) => rest),
      photoData: [],
    }),
  );
  return new File([zipSync(files) as Uint8Array<ArrayBuffer>], `${base}.zip`, { type: 'application/zip' });
}

const isObject = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const damaged = () => new Error('This backup file is damaged. Nothing was changed.');

const isWorkout = (w: Row): boolean =>
  typeof w.startedAt === 'number' &&
  typeof w.day === 'string' &&
  typeof w.name === 'string' &&
  (w.status === 'done' || w.status === 'active') &&
  Array.isArray(w.exerciseIds) &&
  Array.isArray(w.entries) &&
  w.entries.every((e) => isObject(e) && typeof e.exerciseId === 'string' && Array.isArray(e.sets) && e.sets.every(isObject));

const CHECKS: Partial<Record<TableName, (row: Row) => boolean>> = {
  workouts: isWorkout,
  routines: (r) => typeof r.name === 'string' && Array.isArray(r.items) && r.items.every(isObject) && Array.isArray(r.weekdays),
  measurements: (m) => typeof m.value === 'number' && typeof m.day === 'string',
  rehabPlans: (p) => Array.isArray(p.phases) && p.phases.every((x) => isObject(x) && Array.isArray(x.limits) && Array.isArray(x.prescriptions)) && Array.isArray(p.muscles),
  goals: (g) => typeof g.muscle === 'string' && typeof g.type === 'string',
  exercises: (e) => typeof e.name === 'string' && isObject(e.muscles),
};

const buffer = (bytes: Uint8Array): ArrayBuffer => bytes.slice().buffer as ArrayBuffer;

/** Reads and checks a backup without touching the phone's data. */
export async function readBackup(file: Blob): Promise<Backup> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  let zip: Record<string, Uint8Array> | null = null;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try {
      zip = unzipSync(bytes);
    } catch {
      throw damaged();
    }
    const main = zip['backup.json'];
    if (!main) throw new Error(`This isn’t a ${APP_NAME} backup.`);
    text = strFromU8(main);
  } else {
    text = new TextDecoder().decode(bytes);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(`This isn’t a ${APP_NAME} backup.`);
  }
  if (!isObject(raw) || raw.app !== APP_ID || typeof raw.format !== 'number' || !isObject(raw.tables)) {
    throw new Error(`This isn’t a ${APP_NAME} backup.`);
  }
  if (raw.format > BACKUP_FORMAT) throw new Error('This backup comes from a newer version of the app. Update the app first.');

  const tables: Tables = {};
  for (const name of TABLE_NAMES) {
    const rows = raw.tables[name];
    if (rows === undefined) continue;
    const key = db.table(name).schema.primKey.keyPath as string;
    const check = CHECKS[name];
    if (
      !Array.isArray(rows) ||
      !rows.every((r): r is Row => isObject(r) && typeof r[key] === 'string' && (!check || check(r)))
    ) {
      throw damaged();
    }
    tables[name] = rows;
  }
  if (!tables.settings || !tables.workouts) throw damaged();

  if (zip) {
    const archive = zip;
    const photos = tables.photos ?? [];
    tables.photos = photos.map((p) => {
      const thumb = archive[`thumbs/${p.id as string}`];
      if (!thumb) throw damaged();
      return { ...p, thumb: buffer(thumb) };
    });
    tables.photoData = photos.map((p) => {
      const full = archive[`photos/${p.id as string}`];
      if (!full) throw damaged();
      return { id: p.id, bytes: buffer(full) };
    });
  } else {
    delete tables.photos;
    delete tables.photoData;
  }
  return {
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0,
    tables,
    hasPhotos: tables.photos !== undefined,
    workouts: tables.workouts.filter((w) => w.status === 'done').length,
    photos: tables.photos?.length ?? 0,
    measurements: tables.measurements?.length ?? 0,
  };
}

/** Replace what's on the phone with the backup. All or nothing. */
export async function restoreBackup(backup: Backup): Promise<void> {
  const names = TABLE_NAMES.filter((n) => backup.hasPhotos || !PHOTO_TABLES.includes(n));
  const saved = backup.tables.settings?.find((s) => s.id === 'app');
  const settings = {
    ...defaultSettings(),
    ...saved,
    id: 'app',
    onboardedAt: (saved?.onboardedAt as number | null | undefined) ?? Date.now(),
    lastBackupAt: backup.createdAt || null,
  } as Settings;
  await withDatabase(() =>
    db.transaction('rw', names.map((n) => db.table(n)), async () => {
      for (const name of names) {
        await db.table(name).clear();
        await db.table(name).bulkPut(name === 'settings' ? [settings] : (backup.tables[name] ?? []));
      }
    }),
  );
  settingsStore.set(settings);
}

/** Everything gone, as if the app was just installed. */
export async function deleteEverything(): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.tables, async () => {
      for (const table of db.tables) await table.clear();
    }),
  );
}

export async function finishedWorkouts(): Promise<Workout[]> {
  const all = await withDatabase(() => db.workouts.orderBy('startedAt').toArray());
  return all.filter((w) => w.status === 'done');
}
