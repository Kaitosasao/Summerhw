import { useState } from 'react';
import { useExercises, useSettings } from '@/data/stores';
import { exerciseOr } from '@/domain/exercises';
import { newId } from '@/domain/ids';
import type { RehabPrescription } from '@/domain/types';
import { displayToKg, kgToDisplay, weightUnit } from '@/domain/units';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { Button, NumberField, Sheet, TextField } from '@/ui';
import styles from './Rehab.module.css';

/** An exercise the clinician asked for. Mount with a key so it starts fresh. */
export function PrescriptionSheet({ item, onClose, onSave, onRemove }: { item: RehabPrescription | null; onClose: () => void; onSave: (p: RehabPrescription) => void; onRemove?: () => void }) {
  const exercises = useExercises();
  const { units } = useSettings();
  const [draft, setDraft] = useState<RehabPrescription>(
    item ?? { id: newId(), exerciseId: '', sets: 3, repMin: 10, repMax: 10, seconds: null, loadKg: null, restSec: null, perWeek: null, note: '', source: 'clinician' },
  );
  const [sets, setSets] = useState<number | null>(draft.sets);
  const [picking, setPicking] = useState(false);
  const change = (c: Partial<RehabPrescription>) => setDraft((d) => ({ ...d, ...c }));
  const exercise = draft.exerciseId ? exerciseOr(exercises, draft.exerciseId) : null;
  const timed = exercise?.metric === 'time' || exercise?.metric === 'cardio';
  const backwards = !timed && draft.repMin !== null && draft.repMax !== null && draft.repMin > draft.repMax;
  const ready = exercise !== null && sets !== null && !backwards && (!timed || draft.seconds !== null);

  return (
    <Sheet
      open
      size="full"
      onClose={onClose}
      title={item ? 'Change exercise' : 'Add an exercise'}
      footer={
        <Button variant="primary" full disabled={!ready} onClick={() => onSave({ ...draft, sets: sets ?? 1, note: draft.note.trim(), ...(timed ? { repMin: null, repMax: null } : { seconds: null }) })}>
          Save exercise
        </Button>
      }
    >
      <div className={styles.form}>
        <Button full onClick={() => setPicking(true)}>{exercise ? exercise.name : 'Choose the exercise'}</Button>
        <div className={styles.pair}>
          <NumberField label="Sets" whole min={1} max={20} value={sets} onChange={setSets} />
          <NumberField label="Times a week" whole min={1} max={28} value={draft.perWeek} onChange={(perWeek) => change({ perWeek })} />
          {timed ? (
            <NumberField label="Seconds" whole min={1} max={7200} value={draft.seconds} onChange={(seconds) => change({ seconds })} />
          ) : (
            <>
              <NumberField label="Reps, from" whole min={1} max={100} value={draft.repMin} onChange={(repMin) => change({ repMin })} />
              <NumberField label="to" whole min={1} max={100} value={draft.repMax} onChange={(repMax) => change({ repMax })} />
            </>
          )}
          <NumberField label="Weight, at most" unit={weightUnit(units)} min={0} max={999} placeholder="None" value={draft.loadKg === null ? null : Number(kgToDisplay(draft.loadKg, units).toFixed(2))} onChange={(v) => change({ loadKg: v === null ? null : displayToKg(v, units) })} />
        </div>
        {backwards && <p role="alert">The first number of reps should be the smaller one.</p>}
        <TextField label="Note (optional)" placeholder="For example: slow on the way down" value={draft.note} onChange={(note) => change({ note })} maxLength={200} />
        {onRemove && <Button variant="danger" full onClick={onRemove}>Remove exercise</Button>}
      </div>
      <ExercisePicker open={picking} onClose={() => setPicking(false)} onPick={([id]) => id && change({ exerciseId: id })} />
    </Sheet>
  );
}
