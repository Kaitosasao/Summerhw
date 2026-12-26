import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { deletePhoto, loadPhotoBytes, updatePhoto } from '@/data/body';
import { setGoals } from '@/data/goals';
import { useGoals, usePhotos } from '@/data/stores';
import { listMuscles } from '@/domain/attention';
import { dayKey, formatDay } from '@/domain/dates';
import type { Muscle, Photo } from '@/domain/types';
import { attempt, Button, Card, confirm, DateField, EmptyState, goBack, IconButton, LinkButton, MusclePicker, SaveFileButton, Screen, Section, Segmented, Sheet, TextArea, toast } from '@/ui';
import styles from './Body.module.css';
import { ANGLE_NAMES, usePhotoUrl } from './photoParts';

export function PhotoScreen({ id }: { id: string }) {
  const photos = usePhotos();
  if (!photos) return <Screen title="Photo" back="/body/photos"><span /></Screen>;
  const photo = photos.find((p) => p.id === id);
  if (!photo) return <Screen title="Photo" back="/body/photos"><EmptyState title="This photo was deleted" /></Screen>;
  return <Loaded key={id} photo={photo} photos={photos} />;
}

function Loaded({ photo, photos }: { photo: Photo; photos: Photo[] }) {
  const url = usePhotoUrl(photo);
  const [note, setNote] = useState(photo.note);
  const [picking, setPicking] = useState(false);
  const earlier = photos.filter((p) => p.angle === photo.angle && p.day < photo.day).at(-1);
  const save = (change: Parameters<typeof updatePhoto>[1]) => void attempt('Couldn’t save that.', () => updatePhoto(photo.id, change));

  const remove = async () => {
    if (!(await confirm({ title: 'Delete this photo?', body: 'It’s gone from this phone for good, unless it’s in a backup.', action: 'Delete photo', danger: true }))) return;
    await attempt('Couldn’t delete the photo.', async () => {
      await deletePhoto(photo.id);
      goBack('/body/photos');
      toast('Photo deleted.');
    });
  };

  return (
    <Screen
      title={`${ANGLE_NAMES[photo.angle]}, ${formatDay(photo.day, 'short')}`}
      back="/body/photos"
      actions={<IconButton label="Delete photo" onClick={() => void remove()}><Trash2 size={20} aria-hidden /></IconButton>}
    >
      {url && <img src={url} width={photo.width} height={photo.height} className={styles.full} alt={`${ANGLE_NAMES[photo.angle]} of you, ${formatDay(photo.day, 'long')}`} />}
      {earlier && <LinkButton full to={`/body/photos/compare?a=${earlier.id}&b=${photo.id}`}>Compare with {formatDay(earlier.day, 'numeric')}</LinkButton>}
      <Section title="What needs more work?" hint="You decide, the app doesn’t judge photos. What you pick gets extra sets in your goals.">
        <Card>
          <p>{photo.bringUp.length > 0 ? `${listMuscles(photo.bringUp)}.` : 'Look at the photo and pick the muscles you want to grow more.'}</p>
          <Button onClick={() => setPicking(true)}>{photo.bringUp.length > 0 ? 'Change' : 'Pick muscles'}</Button>
        </Card>
      </Section>
      <Section title="Details">
        <Card>
          <Segmented label="Side" value={photo.angle} onChange={(angle) => save({ angle })} options={(['front', 'side', 'back', 'other'] as const).map((a) => ({ value: a, label: ANGLE_NAMES[a] }))} />
          <DateField label="Taken on" value={photo.day} onChange={(d) => d && save({ day: d })} max={dayKey()} />
          <TextArea label="Note" value={note} onChange={(v) => { setNote(v); save({ note: v }); }} maxLength={500} />
          <SaveFileButton
            label="Save a copy outside the app"
            make={async () => {
              const bytes = await loadPhotoBytes(photo.id);
              if (!bytes) throw new Error('The full picture is missing.');
              return new File([bytes], `${photo.day} ${photo.angle}.jpg`, { type: photo.mime });
            }}
          />
        </Card>
      </Section>
      {picking && <BringUpSheet photo={photo} onClose={() => setPicking(false)} />}
    </Screen>
  );
}

/** Marks muscles on the photo and, with that, in the goals. */
export function BringUpSheet({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const goals = useGoals();
  const [picked, setPicked] = useState<Muscle[]>(photo.bringUp);
  const save = () =>
    void attempt('Couldn’t save that.', async () => {
      await updatePhoto(photo.id, { bringUp: picked });
      const removed = photo.bringUp.filter((m) => !picked.includes(m));
      const changes = [
        ...picked.filter((m) => !goals[m].bringUp && goals[m].type !== 'rehab').map((m) => ({ ...goals[m], bringUp: true })),
        ...removed.filter((m) => goals[m].bringUp).map((m) => ({ ...goals[m], bringUp: false })),
      ];
      if (changes.length > 0) await setGoals(changes);
      const rehab = picked.filter((m) => goals[m].type === 'rehab');
      onClose();
      toast(rehab.length > 0 ? `Saved. ${listMuscles(rehab)}: your clinician decides, so that goal stays as it is.` : changes.length > 0 ? 'Saved, and your goals are updated.' : 'Saved.');
    });
  return (
    <Sheet open size="full" onClose={onClose} title="What needs more work?" footer={<Button variant="primary" full onClick={save}>Save</Button>}>
      <MusclePicker label="Muscles" value={picked} onChange={setPicked} />
    </Sheet>
  );
}
