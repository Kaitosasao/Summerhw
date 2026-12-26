import { useState } from 'react';
import { useMeasurements, usePhotos, useSettings } from '@/data/stores';
import { daysBetween, formatDay } from '@/domain/dates';
import { readingsOf } from '@/domain/measurements';
import type { Measurement, Photo } from '@/domain/types';
import { formatMeasurement } from '@/domain/units';
import { Button, Card, EmptyState, Screen, Segmented, Select, useQueryState } from '@/ui';
import styles from './Body.module.css';
import { ANGLE_NAMES, usePhotoUrl } from './photoParts';
import { BringUpSheet } from './PhotoScreen';

/** The weigh-in closest to a day, if there's one within a week. */
function weightNear(readings: readonly Measurement[], day: string): Measurement | undefined {
  return readings
    .filter((r) => Math.abs(daysBetween(r.day, day)) <= 7)
    .sort((a, b) => Math.abs(daysBetween(a.day, day)) - Math.abs(daysBetween(b.day, day)))[0];
}

export function CompareScreen() {
  const photos = usePhotos();
  const weights = readingsOf(useMeasurements() ?? [], 'weight');
  const { units } = useSettings();
  const [a, setA] = useQueryState('a', '');
  const [b, setB] = useQueryState('b', '');
  const [mode, setMode] = useState<'side' | 'over'>('side');
  const [mix, setMix] = useState(50);
  const [picking, setPicking] = useState(false);
  const one = photos?.find((p) => p.id === a);
  const two = photos?.find((p) => p.id === b);
  const urls = [usePhotoUrl(one), usePhotoUrl(two)] as const;
  if (!photos) return <Screen title="Compare" back="/body/photos"><span /></Screen>;
  if (!one || !two) return <Screen title="Compare" back="/body/photos"><EmptyState title="Pick two photos first" /></Screen>;

  // Always the older one first, whichever was tapped first.
  const flip = one.day > two.day;
  const [older, newer] = flip ? [two, one] : [one, two];
  const [olderUrl, newerUrl] = flip ? [urls[1], urls[0]] : urls;
  const options = photos.map((p) => ({ value: p.id, label: `${formatDay(p.day, 'numeric')}, ${ANGLE_NAMES[p.angle].toLowerCase()}` }));
  const days = daysBetween(older.day, newer.day);
  const alt = (p: Photo) => `${ANGLE_NAMES[p.angle]}, ${formatDay(p.day, 'long')}`;
  const caption = (p: Photo) => {
    const w = weightNear(weights, p.day);
    return `${formatDay(p.day, 'numeric')}${w ? ` · ${formatMeasurement(w.value, 'weight', units)}` : ''}`;
  };

  return (
    <Screen title="Compare" back="/body/photos">
      <Segmented label="How" value={mode} onChange={setMode} options={[{ value: 'side', label: 'Side by side' }, { value: 'over', label: 'On top' }]} />
      {mode === 'side' ? (
        <div className={styles.side}>
          <div className={styles.frame}>{olderUrl && <img src={olderUrl} alt={alt(older)} />}</div>
          <div className={styles.frame}>{newerUrl && <img src={newerUrl} alt={alt(newer)} />}</div>
        </div>
      ) : (
        <div className={styles.stack}>
          {olderUrl && <img src={olderUrl} alt={alt(older)} />}
          {newerUrl && <img src={newerUrl} alt={alt(newer)} style={{ opacity: mix / 100 }} />}
        </div>
      )}
      <div className={styles.captions}>
        <span>{caption(older)}</span>
        <span>{caption(newer)}</span>
      </div>
      {mode === 'over' && (
        <input type="range" className={styles.slider} min={0} max={100} value={mix} aria-label="From the older to the newer photo" aria-valuetext={`${mix}% newer photo`} onChange={(e) => setMix(Number(e.target.value))} />
      )}
      <Card>
        <p>{days === 0 ? 'Taken on the same day.' : days < 14 ? `${days} ${days === 1 ? 'day' : 'days'} apart.` : `${Math.round(days / 7)} weeks apart.`} Light, pose and distance change a picture more than a few weeks of training does.</p>
        <Button onClick={() => setPicking(true)}>What needs more work?</Button>
      </Card>
      <Card>
        <Select label="Older" value={older.id} onChange={flip ? setB : setA} options={options} />
        <Select label="Newer" value={newer.id} onChange={flip ? setA : setB} options={options} />
      </Card>
      {picking && <BringUpSheet photo={newer} onClose={() => setPicking(false)} />}
    </Screen>
  );
}
