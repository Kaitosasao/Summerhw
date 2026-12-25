import { useState } from 'react';
import { removeCustomExercise, saveCustomExercise, updateExercisePrefs } from '@/data/exercises';
import { useExercises, useGoals, useSettings } from '@/data/stores';
import { describeRest } from '@/domain/describe';
import { restSecondsFor } from '@/domain/goals';
import { newId } from '@/domain/ids';
import { mainMuscle, MUSCLE_NAMES, directMuscles, helperMuscles } from '@/domain/muscles';
import { incrementFor } from '@/domain/progression';
import { barWeight } from '@/domain/exercises';
import { EQUIPMENT, type BarType, type CustomExercise, type Equipment, type Exercise, type Id, type Metric, type Muscle, type MuscleWeights } from '@/domain/types';
import { displayToKg, formatWeight, kgToDisplay, weightUnit } from '@/domain/units';
import { LIBRARY_BY_ID } from '@/library/exercises';
import { attempt, Button, confirm, EmptyState, goBack, MusclePicker, navigate, NumberField, Screen, Section, Select, Switch, TextArea, TextField, toast } from '@/ui';
import { BAR_NAMES, EQUIPMENT_NAMES, METRIC_NAMES } from './names';

const BLANK: Exercise = {
  id: '',
  name: '',
  equipment: 'other',
  metric: 'weightReps',
  compound: false,
  unilateral: false,
  muscles: {},
  bar: null,
  aliases: [],
  cue: '',
  custom: true,
  archived: false,
  favorite: false,
  restSec: null,
  incrementKg: null,
  barKg: null,
  splitSides: false,
  note: '',
};
const RESTS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

export function ExerciseEditor({ id }: { id: Id | null }) {
  const exercise = useExercises().get(id ?? '');
  if (id !== null && !exercise) {
    return (
      <Screen title="Edit exercise" back="/exercises">
        <EmptyState title="This exercise doesn’t exist any more" />
      </Screen>
    );
  }
  return <Editing key={id ?? 'new'} original={exercise ?? BLANK} isNew={id === null} />;
}

/** Keep the weights of muscles that stay chosen; new ones get the usual amount. */
function withMuscles(before: MuscleWeights, direct: readonly Muscle[], helpers: readonly Muscle[]): MuscleWeights {
  const keep = (m: Muscle, usual: number) => {
    const old = before[m];
    return old !== undefined && old >= 1 === usual >= 1 ? old : usual;
  };
  return Object.fromEntries([
    ...direct.map((m) => [m, keep(m, 1)]),
    ...helpers.filter((m) => !direct.includes(m)).map((m) => [m, keep(m, 0.5)]),
  ]) as MuscleWeights;
}

function Editing({ original, isNew }: { original: Exercise; isNew: boolean }) {
  const settings = useSettings();
  const goals = useGoals();
  const { units } = settings;
  const [draft, setDraft] = useState(original);
  const [direct, setDirect] = useState(() => directMuscles(original.muscles));
  const [helpers, setHelpers] = useState(() => helperMuscles(original.muscles));
  const [busy, setBusy] = useState(false);
  const change = (c: Partial<Exercise>) => setDraft((d) => ({ ...d, ...c }));
  const muscles = withMuscles(original.muscles, direct, helpers);
  const library = LIBRARY_BY_ID.get(original.id);
  const dirty = draft !== original || direct.join() !== directMuscles(original.muscles).join() || helpers.join() !== helperMuscles(original.muscles).join();

  const save = async () => {
    setBusy(true);
    const id = isNew ? newId() : original.id;
    const ok = await attempt('Couldn’t save the exercise.', async () => {
      if (draft.custom) {
        const own: CustomExercise = {
          id,
          name: draft.name.trim(),
          equipment: draft.equipment,
          metric: draft.metric,
          compound: draft.compound,
          unilateral: draft.unilateral,
          muscles,
          bar: draft.equipment === 'barbell' ? draft.bar : null,
          aliases: draft.aliases,
          cue: draft.cue.trim(),
          createdAt: Date.now(),
        };
        await saveCustomExercise(own);
      }
      const sameAsLibrary = library && JSON.stringify(Object.entries(library.muscles).sort()) === JSON.stringify(Object.entries(muscles).sort());
      await updateExercisePrefs(id, {
        muscles: draft.custom || sameAsLibrary ? null : muscles,
        restSec: draft.restSec,
        incrementKg: draft.incrementKg,
        barKg: draft.barKg,
        splitSides: draft.unilateral && draft.splitSides,
        note: draft.note.trim(),
        archived: draft.archived,
      });
      return true;
    });
    setBusy(false);
    if (!ok) return;
    if (isNew) navigate(`/exercises/${id}`, { replace: true });
    else goBack(`/exercises/${id}`);
  };

  const cancel = async () => {
    if (dirty && !(await confirm({ title: 'Throw away your changes?', action: 'Throw away', danger: true }))) return;
    goBack('/exercises');
  };

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${original.name}?`, body: 'If you’ve ever logged it, it’s only hidden, so old workouts keep their name.', action: 'Delete exercise', danger: true }))) return;
    const result = await attempt('Couldn’t delete the exercise.', () => removeCustomExercise(original.id));
    if (!result) return;
    navigate('/exercises', { replace: true });
    toast(result === 'deleted' ? 'Exercise deleted.' : 'Exercise hidden.');
  };

  const withNow = { ...draft, muscles };
  const usualRest = restSecondsFor({ ...withNow, restSec: null }, goals);
  const usualStep = incrementFor({ ...withNow, incrementKg: null }, units);
  const usualBar = barWeight({ ...withNow, barKg: null }, settings);
  const toKg = (v: number | null) => (v === null ? null : displayToKg(v, units));
  const show = (kg: number | null) => (kg === null ? null : kgToDisplay(kg, units));
  const rests = [...new Set([...RESTS, ...(draft.restSec === null ? [] : [draft.restSec])])].sort((a, b) => a - b);

  return (
    <Screen
      title={isNew ? 'New exercise' : original.name}
      heading={<h1 style={{ fontSize: '1rem' }}>{isNew ? 'New exercise' : 'Edit exercise'}</h1>}
      footer={
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--gap-3)' }}>
          <Button onClick={() => void cancel()}>Cancel</Button>
          <Button
            variant="primary"
            busy={busy}
            disabled={draft.custom && (draft.name.trim() === '' || mainMuscle(muscles) === null)}
            onClick={() => void save()}
          >
            Save
          </Button>
        </div>
      }
    >
      {draft.custom ? (
        <>
          <TextField label="Name" value={draft.name} maxLength={80} onChange={(name) => change({ name })} />
          <Select<Equipment>
            label="Equipment"
            value={draft.equipment}
            onChange={(equipment) => change({ equipment, bar: equipment === 'barbell' ? (draft.bar ?? 'olympic') : null })}
            options={EQUIPMENT.map((e) => ({ value: e, label: EQUIPMENT_NAMES[e] }))}
          />
          {draft.equipment === 'barbell' && (
            <Select<BarType>
              label="Bar"
              value={draft.bar ?? 'olympic'}
              onChange={(bar) => change({ bar })}
              options={(Object.keys(BAR_NAMES) as BarType[]).map((b) => ({ value: b, label: BAR_NAMES[b] }))}
            />
          )}
          {isNew ? (
            <Select<Metric>
              label="What to log"
              value={draft.metric}
              onChange={(metric) => change({ metric })}
              options={(Object.keys(METRIC_NAMES) as Metric[]).map((m) => ({ value: m, label: METRIC_NAMES[m] }))}
              hint="You can’t change this later."
            />
          ) : (
            <p>Logs: {METRIC_NAMES[draft.metric].toLowerCase()}</p>
          )}
          <Switch label="Uses several joints" detail="Like a squat or a press. Gets longer rests." checked={draft.compound} onChange={(compound) => change({ compound })} />
          <Switch label="One side at a time" checked={draft.unilateral} onChange={(unilateral) => change({ unilateral })} />
          <TextArea label="How to do it" value={draft.cue} rows={2} onChange={(cue) => change({ cue })} />
        </>
      ) : (
        <h2>{original.name}</h2>
      )}

      <Section title="Trains directly" hint="Each set counts as one set for these muscles.">
        <MusclePicker
          label="Trains directly"
          value={direct}
          onChange={(m) => {
            setDirect(m);
            setHelpers(helpers.filter((h) => !m.includes(h)));
          }}
        />
      </Section>
      <Section title="Helps out" hint="Each set counts as half a set for these.">
        <MusclePicker
          label="Helps out"
          value={helpers}
          onChange={(m) => {
            setHelpers(m);
            setDirect(direct.filter((d) => !m.includes(d)));
          }}
        />
      </Section>
      {library && JSON.stringify(library.muscles) !== JSON.stringify(muscles) && (
        <Button
          onClick={() => {
            setDirect(directMuscles(library.muscles));
            setHelpers(helperMuscles(library.muscles));
          }}
        >
          Back to {directMuscles(library.muscles).map((m) => MUSCLE_NAMES[m].toLowerCase()).join(', ')}
        </Button>
      )}

      <Section title="When you do it">
        <Select
          label="Rest after each set"
          value={draft.restSec === null ? 'usual' : String(draft.restSec)}
          onChange={(v) => change({ restSec: v === 'usual' ? null : Number(v) })}
          options={[{ value: 'usual', label: `Usual (${describeRest(usualRest)})` }, ...rests.map((s) => ({ value: String(s), label: describeRest(s) }))]}
        />
        {draft.metric !== 'cardio' && (
          <NumberField
            label="Smallest weight step"
            unit={weightUnit(units)}
            placeholder={formatWeight(usualStep, units)}
            min={0.1}
            max={100}
            value={show(draft.incrementKg)}
            onChange={(v) => change({ incrementKg: toKg(v) })}
            hint="What the plus and minus buttons and suggestions add."
          />
        )}
        {usualBar !== null && (
          <NumberField
            label="Weight of the empty bar"
            unit={weightUnit(units)}
            placeholder={formatWeight(usualBar, units)}
            max={100}
            value={show(draft.barKg)}
            onChange={(v) => change({ barKg: toKg(v) })}
          />
        )}
        {draft.unilateral && (
          <Switch
            label="Log left and right apart"
            detail="Handy after an injury, to see both sides catch up."
            checked={draft.splitSides}
            onChange={(splitSides) => change({ splitSides })}
          />
        )}
        <TextArea label="Your note" hint="Shown every time you do this exercise. Seat height, grip, and so on." value={draft.note} rows={2} onChange={(note) => change({ note })} />
        <Switch label="Hide from the list" checked={draft.archived} onChange={(archived) => change({ archived })} />
      </Section>
      {!isNew && draft.custom && (
        <Button variant="danger" full onClick={() => void remove()}>
          Delete exercise
        </Button>
      )}
    </Screen>
  );
}
