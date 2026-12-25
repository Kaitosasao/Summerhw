import { FileDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { countKnown, importLog } from '@/data/imports';
import { useExercises, useSettings } from '@/data/stores';
import { dayKey, formatDay } from '@/domain/dates';
import { detectLog, readLog } from '@/domain/importLogs';
import type { Id, Units } from '@/domain/types';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { matchExerciseName } from '@/library/search';
import { attempt, Button, Card, List, navigate, Notice, PickFileButton, Row, Screen, Section, Segmented, toast } from '@/ui';

interface Loaded {
  text: string;
  source: 'strong' | 'hevy';
  needsUnit: boolean;
  known: number;
}

const NEW = 'new';

export function ImportScreen() {
  const exercises = useExercises();
  const settings = useSettings();
  const [file, setFile] = useState<Loaded | null>(null);
  const [unit, setUnit] = useState<Units | null>(null);
  /** The user's own choices: an exercise id, or 'new'. */
  const [picked, setPicked] = useState<Record<string, Id>>({});
  const [picking, setPicking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (files: File[]) =>
    void attempt('Couldn’t read the file.', async () => {
      const f = files[0];
      if (!f) return;
      const text = await f.text();
      const kind = detectLog(text);
      const known = await countKnown(readLog(text, 'metric'));
      setFile({ text, ...kind, known });
      setUnit(kind.needsUnit ? null : settings.units);
      setPicked({});
    });

  const log = useMemo(() => (file && unit ? readLog(file.text, unit) : null), [file, unit]);
  const names = useMemo(() => {
    if (!log) return [];
    const uses = new Map<string, number>();
    for (const w of log.workouts) for (const e of w.entries) uses.set(e.name, (uses.get(e.name) ?? 0) + 1);
    const all = [...exercises.values()];
    return [...uses].map(([name, times]) => ({ name, times, match: matchExerciseName(name, all)?.id ?? null })).sort((a, b) => b.times - a.times);
  }, [log, exercises]);
  const idFor = (n: (typeof names)[number]): Id | null => {
    const own = picked[n.name];
    return own === NEW ? null : (own ?? n.match);
  };
  const unknown = names.filter((n) => n.match === null || picked[n.name] !== undefined);
  const matched = names.filter((n) => !unknown.includes(n));

  const run = async () => {
    if (!log) return;
    setBusy(true);
    const chosen = new Map(names.flatMap((n): [string, Id][] => { const id = idFor(n); return id ? [[n.name, id]] : []; }));
    const result = await attempt('Couldn’t import the workouts.', () => importLog(log, chosen, exercises));
    setBusy(false);
    if (!result) return;
    navigate('/history', { replace: true });
    toast(`${result.added} workouts added.${result.skipped > 0 ? ` ${result.skipped} were already here.` : ''}`);
  };

  const row = (n: (typeof names)[number]) => {
    const id = idFor(n);
    return (
      <Row
        key={n.name}
        title={n.name}
        detail={id ? `Becomes ${exercises.get(id)?.name ?? ''}` : 'Becomes a new exercise of your own'}
        value={`${n.times}×`}
        onClick={() => setPicking(n.name)}
      />
    );
  };
  const first = log?.workouts[0];
  const last = log?.workouts.at(-1);
  const fresh = log && file ? log.workouts.length - file.known : 0;

  return (
    <Screen
      title="Import workouts"
      back="/settings"
      footer={
        log && (
          <Button variant="primary" size="l" full busy={busy} disabled={fresh === 0} onClick={() => void run()}>
            {fresh === 0 ? 'Already imported' : `Import ${fresh.toLocaleString()} ${fresh === 1 ? 'workout' : 'workouts'}`}
          </Button>
        )
      }
    >
      {!file && (
        <>
          <Section title="From Strong">
            <Card>
              <p>In Strong: open Settings, tap Export Workouts (sometimes under Data Management) and save the file to Files.</p>
            </Card>
          </Section>
          <Section title="From Hevy">
            <Card>
              <p>In Hevy: Profile, Settings, Export &amp; Import Data, Export Workouts. Save the file to Files.</p>
            </Card>
          </Section>
        </>
      )}
      <PickFileButton label={file ? 'Choose another file' : 'Choose the file'} variant={file ? 'secondary' : 'primary'} full icon={<FileDown size={18} aria-hidden />} onPick={open} />

      {file?.needsUnit && (
        <Section title="Are the weights in this file kg or lb?" hint="Strong doesn’t say so in the file. Use what Strong was set to.">
          <Segmented<Units | 'ask'>
            label="Unit in the file"
            value={unit ?? 'ask'}
            onChange={(u) => u !== 'ask' && setUnit(u)}
            options={[{ value: 'metric', label: 'kg' }, { value: 'imperial', label: 'lb' }]}
          />
        </Section>
      )}

      {log && first && last && (
        <>
          <Notice tone="good" title={`${log.workouts.length.toLocaleString()} ${log.workouts.length === 1 ? 'workout' : 'workouts'} from ${file?.source === 'hevy' ? 'Hevy' : 'Strong'}`}>
            From {formatDay(dayKey(first.startedAt), 'numeric')} to {formatDay(dayKey(last.startedAt), 'numeric')}.
            {(file?.known ?? 0) > 0 && ` ${file?.known} are already on this phone and will be skipped.`}
            {log.skippedRows > 0 && ` ${log.skippedRows} empty or unreadable rows are left out.`}
          </Notice>
          {unknown.length > 0 && (
            <Section title="Check these" hint="Tap one to choose which exercise it is. New exercises don’t have muscles yet; add those later on their page.">
              <List>{unknown.map(row)}</List>
            </Section>
          )}
          {matched.length > 0 && (
            <Section title={`${matched.length} recognised`} hint="Not right? Tap to change it.">
              <List>{matched.map(row)}</List>
            </Section>
          )}
        </>
      )}
      <ExercisePicker
        open={picking !== null}
        title={picking ?? ''}
        onClose={() => setPicking(null)}
        onPick={([id]) => picking && id && setPicked({ ...picked, [picking]: id })}
      />
    </Screen>
  );
}
