import { HardDriveDownload, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { deleteEverything, finishedWorkouts, makeBackup, readBackup, restoreBackup, type Backup } from '@/data/backup';
import { askToKeepData } from '@/data/boot';
import { updateSettings } from '@/data/settings';
import { useExercises, usePhotos, useSettings, useWorkouts } from '@/data/stores';
import { workoutsToCsv } from '@/domain/csv';
import { dayKey, formatDay } from '@/domain/dates';
import { attempt, Button, Card, confirm, LinkButton, navigate, Notice, PickFileButton, SaveFileButton, Screen, Section, Switch, toast } from '@/ui';

const count = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function BackupScreen() {
  const settings = useSettings();
  const exercises = useExercises();
  const photos = usePhotos()?.length ?? 0;
  const workouts = useWorkouts()?.length ?? 0;
  const [withPhotos, setWithPhotos] = useState(false);
  const [kept, setKept] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void askToKeepData().then(setKept);
  }, []);

  const restore = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    const backup: Backup | undefined = await attempt('Couldn’t read the file.', () => readBackup(file));
    setBusy(false);
    if (!backup) return;
    const has = [count(backup.workouts, 'workout', 'workouts'), backup.hasPhotos ? count(backup.photos, 'photo', 'photos') : ''].filter(Boolean).join(' and ');
    const from = backup.createdAt ? ` from ${formatDay(dayKey(backup.createdAt), 'numeric')}` : '';
    const yes = await confirm({
      title: 'Replace everything with this backup?',
      body: `The backup${from} has ${has}. ${workouts > 0 ? `The ${count(workouts, 'workout', 'workouts')} on this phone now will be replaced. ` : ''}${backup.hasPhotos || photos === 0 ? '' : 'Your photos stay: this file has none.'}`,
      action: 'Restore backup',
      danger: workouts > 0,
    });
    if (!yes) return;
    setBusy(true);
    const ok = await attempt('Couldn’t restore the backup.', async () => (await restoreBackup(backup), true));
    setBusy(false);
    if (!ok) return;
    navigate('/', { replace: true });
    toast(`Restored ${count(backup.workouts, 'workout', 'workouts')}.`);
  };

  const wipe = async () => {
    if (!(await confirm({ title: 'Delete all your data?', body: 'Workouts, routines, measurements, photos, rehab and settings on this phone. Make a backup first if you might want them back.', action: 'Continue', danger: true }))) return;
    if (!(await confirm({ title: 'Really delete everything?', body: 'This can’t be undone.', action: 'Delete everything', cancel: 'Keep my data', danger: true }))) return;
    const ok = await attempt('Couldn’t delete everything.', async () => (await deleteEverything(), true));
    if (!ok) return;
    window.location.hash = '#/';
    window.location.reload();
  };

  return (
    <Screen title="Backup" back="/settings">
      <Notice tone={settings.lastBackupAt ? 'info' : 'caution'} title={settings.lastBackupAt ? `Last backup: ${formatDay(dayKey(settings.lastBackupAt), 'long')}` : 'No backup yet'}>
        Your data is only on this phone. Save a backup to Files or iCloud Drive now and then. Deleting the app from your Home Screen deletes the data too.
      </Notice>
      <Section title="Make a backup">
        <Card>
          <p>Everything in one file: {count(workouts, 'workout', 'workouts')}, routines, goals, measurements and rehab.</p>
          {photos > 0 && <Switch label={`Include ${count(photos, 'photo', 'photos')}`} detail="Makes the file a lot bigger." checked={withPhotos} onChange={setWithPhotos} />}
          <SaveFileButton
            key={String(withPhotos)}
            label="Save backup"
            variant="primary"
            full
            icon={<HardDriveDownload size={18} aria-hidden />}
            make={() => makeBackup(withPhotos)}
            onSaved={() => {
              void attempt('Couldn’t save that.', () => updateSettings({ lastBackupAt: Date.now() }));
              toast('Backup saved.');
            }}
          />
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-small)' }}>The file isn’t locked: anyone who has it can read it. Keep it somewhere private.</p>
        </Card>
      </Section>
      <Section title="Restore">
        <Card>
          <p>Choose a backup file. You see what’s in it before anything changes.</p>
          <PickFileButton label="Choose a backup" full busy={busy} icon={<RotateCcw size={18} aria-hidden />} onPick={(f) => void restore(f)} />
          <LinkButton to="/settings/import" full>
            Coming from Strong or Hevy?
          </LinkButton>
        </Card>
      </Section>
      <Section title="For a spreadsheet">
        <Card>
          <p>All your sets as a CSV file for Excel, Numbers or Google Sheets.</p>
          <SaveFileButton
            label="Save as CSV"
            full
            disabled={workouts === 0}
            make={async () => new File([workoutsToCsv(await finishedWorkouts(), exercises, settings.units)], `Workouts ${dayKey()}.csv`, { type: 'text/csv' })}
          />
        </Card>
      </Section>
      {kept === false && <Notice title="Your phone may clean up">Without the app on your Home Screen, the phone can delete data it hasn’t seen used for a while. Add the app to your Home Screen and keep backups.</Notice>}
      <Section title="Start over">
        <Button variant="danger" full icon={<Trash2 size={18} aria-hidden />} onClick={() => void wipe()}>
          Delete all my data
        </Button>
      </Section>
    </Screen>
  );
}
