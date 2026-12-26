import { Camera, Images } from 'lucide-react';
import { useState } from 'react';
import { deletePhoto, savePhoto } from '@/data/body';
import { preparePhoto } from '@/data/images';
import { usePhotos } from '@/data/stores';
import { dayKey, formatDay } from '@/domain/dates';
import type { Photo, PhotoAngle } from '@/domain/types';
import { attempt, Button, Card, cx, DateField, Link, navigate, PickFileButton, Screen, Section, Segmented, toast, useQueryState } from '@/ui';
import styles from './Body.module.css';
import { ANGLE_NAMES, Thumb } from './photoParts';

const ANGLES: PhotoAngle[] = ['front', 'side', 'back', 'other'];

export function PhotosScreen() {
  const photos = usePhotos();
  const [day, setDay] = useState(dayKey());
  const [angle, setAngle] = useState<PhotoAngle>('front');
  const [show, setShow] = useQueryState('angle', 'all');
  const [busy, setBusy] = useState(false);
  /** Null when not choosing. */
  const [compare, setCompare] = useState<string[] | null>(null);
  if (!photos) return <Screen title="Photos" back="/body"><span /></Screen>;

  const add = async (files: File[]) => {
    setBusy(true);
    const saved: string[] = [];
    await attempt('Couldn’t save the photo.', async () => {
      // One at a time: several big pictures at once is too much for a phone.
      for (const file of files) {
        const { photo, bytes } = await preparePhoto(file, day, angle);
        await savePhoto(photo, bytes);
        saved.push(photo.id);
      }
    });
    setBusy(false);
    if (saved.length === 0) return;
    toast(saved.length === 1 ? `${ANGLE_NAMES[angle]} photo saved.` : `${saved.length} photos saved.`, {
      action: { label: 'Undo', run: () => void attempt('Couldn’t undo that.', async () => void (await Promise.all(saved.map(deletePhoto)))) },
    });
    if (files.length === 1 && angle !== 'other') setAngle(angle === 'front' ? 'side' : angle === 'side' ? 'back' : 'front');
  };

  const visible = photos.filter((p) => show === 'all' || p.angle === show);
  const days = [...new Set(visible.map((p) => p.day))];
  const tap = (p: Photo) => {
    if (!compare) return;
    if (compare.includes(p.id)) setCompare(compare.filter((id) => id !== p.id));
    else if (compare.length === 0) setCompare([p.id]);
    else navigate(`/body/photos/compare?a=${compare[0]}&b=${p.id}`);
  };

  return (
    <Screen
      title="Photos"
      back="/body"
      actions={photos.length > 1 && <Button size="s" variant="quiet" onClick={() => setCompare(compare ? null : [])}>{compare ? 'Cancel' : 'Compare'}</Button>}
    >
      {compare ? (
        <Card><p aria-live="polite">{compare.length === 0 ? 'Tap the first photo.' : 'Now tap the second one.'}</p></Card>
      ) : (
        <Card>
          <Segmented label="Which side" value={angle} onChange={setAngle} options={ANGLES.map((a) => ({ value: a, label: ANGLE_NAMES[a] }))} />
          <DateField label="Taken on" value={day} onChange={(d) => d && setDay(d)} max={dayKey()} />
          <div className={styles.actions}>
            <PickFileButton label="Take photo" accept="image/*" capture="environment" variant="primary" full busy={busy} icon={<Camera size={18} aria-hidden />} onPick={(f) => void add(f)} />
            <PickFileButton label="Choose" accept="image/*" multiple full busy={busy} icon={<Images size={18} aria-hidden />} onPick={(f) => void add(f)} />
          </div>
          <p>Same spot, same light, same distance. Photos are only stored in this app on this phone.</p>
        </Card>
      )}
      {photos.length > 0 && (
        <Segmented label="Show" value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, ...(['front', 'side', 'back'] as const).map((a) => ({ value: a as string, label: ANGLE_NAMES[a] }))]} />
      )}
      {photos.length > 0 && visible.length === 0 && <Card>No photos from this side yet.</Card>}
      {days.map((d) => (
        <Section key={d} title={formatDay(d, 'numeric')}>
          <div className={styles.grid}>
            {visible.filter((p) => p.day === d).map((p) => {
              const label = `${ANGLE_NAMES[p.angle]}, ${formatDay(p.day, 'long')}`;
              const inside = (
                <>
                  <Thumb photo={p} />
                  <span className={styles.tag}>{ANGLE_NAMES[p.angle]}</span>
                </>
              );
              return compare ? (
                <button key={p.id} type="button" aria-label={label} aria-pressed={compare.includes(p.id)} className={cx(styles.thumb, compare.includes(p.id) && styles.chosen)} onClick={() => tap(p)}>{inside}</button>
              ) : (
                <Link key={p.id} to={`/body/photos/${p.id}`} aria-label={label} className={styles.thumb}>{inside}</Link>
              );
            })}
          </div>
        </Section>
      ))}
    </Screen>
  );
}
