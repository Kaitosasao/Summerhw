import { useState } from 'react';
import { useExercises, useSettings } from '@/data/stores';
import { exerciseOr } from '@/domain/exercises';
import { newId } from '@/domain/ids';
import { MUSCLE_NAMES } from '@/domain/muscles';
import { LIMIT_NAMES } from '@/domain/rehab';
import { MUSCLES, type LimitType, type Muscle, type RehabLimit } from '@/domain/types';
import { displayToKg, kgToDisplay, weightUnit } from '@/domain/units';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { Button, Notice, NumberField, Segmented, Select, Sheet, TextField } from '@/ui';
import styles from './Rehab.module.css';

const TYPES: LimitType[] = ['block', 'maxLoad', 'maxReps', 'maxSets', 'maxRange', 'weightBearing', 'note'];
const NEEDS_VALUE: LimitType[] = ['maxLoad', 'maxReps', 'maxSets', 'maxRange'];
/** The app can only check these when it knows what they're about. */
const NEEDS_TARGET: LimitType[] = ['block', 'maxLoad', 'maxReps', 'maxSets'];
type Target = 'exercise' | 'muscle' | 'all';

/** Add or change one limit. Mount with a key so it starts fresh. */
export function LimitSheet({ limit, onClose, onSave, onRemove }: { limit: RehabLimit | null; onClose: () => void; onSave: (l: RehabLimit) => void; onRemove?: () => void }) {
  const exercises = useExercises();
  const { units } = useSettings();
  const [type, setType] = useState<LimitType>(limit?.type ?? 'block');
  const [target, setTarget] = useState<Target>(limit === null || limit.exerciseId ? 'exercise' : limit.muscle ? 'muscle' : 'all');
  const [exerciseId, setExerciseId] = useState(limit?.exerciseId ?? null);
  const [muscle, setMuscle] = useState<Muscle | null>(limit?.muscle ?? null);
  const shown = (l: RehabLimit | null) => (l === null || l.value === null ? null : l.type === 'maxLoad' ? Number(kgToDisplay(l.value, units).toFixed(2)) : l.value);
  const [value, setValue] = useState<number | null>(shown(limit));
  const [note, setNote] = useState(limit?.note ?? '');
  const [picking, setPicking] = useState(false);

  const needsValue = NEEDS_VALUE.includes(type);
  const needsTarget = NEEDS_TARGET.includes(type);
  const where: Target = needsTarget && target === 'all' ? 'exercise' : target;
  const missing =
    (where === 'exercise' && exerciseId === null) || (where === 'muscle' && muscle === null) || (needsValue && value === null) || (!needsValue && type !== 'block' && !note.trim());

  const save = () => {
    // Not touched: keep the exact number, so rounding never looks like a change.
    const same = limit !== null && limit.type === type && value === shown(limit);
    onSave({
      id: limit?.id ?? newId(),
      type,
      exerciseId: where === 'exercise' ? exerciseId : null,
      muscle: where === 'muscle' ? muscle : null,
      value: !needsValue || value === null ? null : same ? limit.value : type === 'maxLoad' ? displayToKg(value, units) : value,
      note: note.trim(),
      createdAt: limit?.createdAt ?? Date.now(),
    });
  };

  return (
    <Sheet open size="full" onClose={onClose} title={limit ? 'Change limit' : 'Add a limit'} footer={<Button variant="primary" full disabled={missing} onClick={save}>Save limit</Button>}>
      <div className={styles.form}>
        <Select label="What did your clinician say?" value={type} onChange={(t) => { setType(t); if (t !== type) setValue(null); }} options={TYPES.map((t) => ({ value: t, label: LIMIT_NAMES[t] }))} />
        <div>
          <p className={styles.label}>For what?</p>
          <Segmented<Target>
            label="For what"
            value={where}
            onChange={setTarget}
            options={[{ value: 'exercise', label: 'An exercise' }, { value: 'muscle', label: 'A muscle' }, ...(needsTarget ? [] : [{ value: 'all' as const, label: 'Everything' }])]}
          />
        </div>
        {where === 'exercise' && <Button full onClick={() => setPicking(true)}>{exerciseId ? exerciseOr(exercises, exerciseId).name : 'Choose the exercise'}</Button>}
        {where === 'muscle' && (
          <Select<Muscle | ''> label="Muscle" value={muscle ?? ''} onChange={(m) => setMuscle(m === '' ? null : m)} options={[{ value: '', label: 'Choose' }, ...MUSCLES.map((m) => ({ value: m, label: MUSCLE_NAMES[m] }))]} hint="Applies to every exercise that trains it directly. Exercises where it only helps show a warning." />
        )}
        {needsValue && (
          <NumberField
            label={type === 'maxLoad' ? 'No more than' : type === 'maxRange' ? 'Bend no further than' : 'No more than'}
            unit={type === 'maxLoad' ? weightUnit(units) : type === 'maxRange' ? '°' : type === 'maxReps' ? 'reps' : 'sets'}
            whole={type !== 'maxLoad'}
            min={type === 'maxLoad' || type === 'maxRange' ? 0 : 1}
            max={type === 'maxRange' ? 180 : 999}
            value={value}
            onChange={setValue}
          />
        )}
        {type === 'maxRange' && <Notice>The app can’t measure how far you bend. It reminds you of this number during the exercise.</Notice>}
        <TextField label={type === 'weightBearing' || type === 'note' ? 'What exactly?' : 'Note (optional)'} placeholder={type === 'weightBearing' ? 'For example: half your weight, with crutches' : 'In your clinician’s words'} value={note} onChange={setNote} maxLength={200} />
        {onRemove && <Button variant="danger" full onClick={onRemove}>Remove limit</Button>}
      </div>
      <ExercisePicker open={picking} onClose={() => setPicking(false)} onPick={([id]) => id && setExerciseId(id)} />
    </Sheet>
  );
}
