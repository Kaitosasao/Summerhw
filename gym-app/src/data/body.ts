import type { Id, Measurement, Photo } from '@/domain/types';
import { db, withDatabase } from './db';

export async function saveMeasurements(measurements: readonly Measurement[]): Promise<void> {
  await withDatabase(() => db.measurements.bulkPut(measurements));
}

/** Returns a function for Undo. */
export async function deleteMeasurement(id: Id): Promise<(() => Promise<void>) | null> {
  const removed = await withDatabase(() => db.measurements.get(id));
  if (!removed) return null;
  await withDatabase(() => db.measurements.delete(id));
  return async () => {
    await withDatabase(() => db.measurements.put(removed));
  };
}

/** Save a photo: its details with a small preview, and the full image. */
export async function savePhoto(photo: Photo, bytes: ArrayBuffer): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.photos, db.photoData, async () => {
      await db.photos.put(photo);
      await db.photoData.put({ id: photo.id, bytes });
    }),
  );
}

/** Change the day, angle, note or picked muscles of a photo. */
export async function updatePhoto(
  id: Id,
  change: Partial<Pick<Photo, 'day' | 'angle' | 'note' | 'bringUp'>>,
): Promise<void> {
  await withDatabase(() => db.photos.update(id, change));
}

export async function loadPhotoBytes(id: Id): Promise<ArrayBuffer | null> {
  return (await withDatabase(() => db.photoData.get(id)))?.bytes ?? null;
}

/** Returns a function for Undo. */
export async function deletePhoto(id: Id): Promise<(() => Promise<void>) | null> {
  const removed = await withDatabase(() =>
    db.transaction('rw', db.photos, db.photoData, async () => {
      const photo = await db.photos.get(id);
      const data = await db.photoData.get(id);
      await db.photos.delete(id);
      await db.photoData.delete(id);
      return photo ? { photo, data } : null;
    }),
  );
  if (!removed) return null;
  return async () => {
    await withDatabase(() =>
      db.transaction('rw', db.photos, db.photoData, async () => {
        await db.photos.put(removed.photo);
        if (removed.data) await db.photoData.put(removed.data);
      }),
    );
  };
}
