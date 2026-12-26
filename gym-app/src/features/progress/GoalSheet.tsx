import { useState } from 'react';
import { setGoals } from '@/data/goals';
import { dayKey } from '@/domain/dates';
import { GOAL_DEFAULTS } from '@/domain/defaults';
import { makeGoal } from '@/domain/goals';
import { MUSCLE_NAMES } from '@/domain/muscles';
import type { GoalType, MuscleGoal } from '@/domain/types';
import { attempt, Button, NumberField, OptionCards, Select, Sheet, Switch, toast } from '@/ui';
import styles from './Progress.module.css';

const TYPES: GoalType[] = ['hypertrophy', 'strength', 'general', 'rehab'];
const RESTS = [30, 45, 60, 90, 120, 150, 180, 240, 300];
const restText = (s: number) => (s < 60 ? `${s} seconds` : `${s / 60} ${s === 60 ? 'minute' : 'minutes'}`);

/** Change one muscle's goal. Mount with a key so it starts fresh. */
export function GoalSheet({ goal, onClose }: { goal: MuscleGoal; onClose: () => void }) {
  const [draft, setDraft] = useState(goal);
  const [busy, setBusy] = useState(false);
  const change = (c: Partial<MuscleGoal>) => setDraft((d) => ({ ...d, ...c }));
  const rehab = draft.type === 'rehab';

  const order = (lo: number | null, hi: number | null, what: string) =>
    lo !== null && hi !== null && lo > hi ? `The first number of ${what} should be the smaller one.` : null;
  const missing = !rehab && [draft.setsMin, draft.setsMax, draft.repMin, draft.repMax].includes(null);
  const problem = rehab ? null : missing ? 'Fill in all four numbers.' : (order(draft.setsMin, draft.setsMax, 'sets') ?? order(draft.repMin, draft.repMax, 'reps'));

  const save = async () => {
    setBusy(true);
    const ok = await attempt('Couldn’t save the goal.', async () => (await setGoals([draft]), true));
    setBusy(false);
    if (!ok) return;
    toast(`${MUSCLE_NAMES[goal.muscle]}: goal saved.`);
    onClose();
  };

  return (
    <Sheet
      open
      size="full"
      onClose={onClose}
      title={MUSCLE_NAMES[goal.muscle]}
      footer={<Button variant="primary" full busy={busy} disabled={problem !== null} onClick={() => void save()}>Save goal</Button>}
    >
      <div className={styles.sheet}>
        <OptionCards
          label="What do you want?"
          value={draft.type}
          onChange={(type) => change({ ...makeGoal(goal.muscle, type, dayKey()), id: draft.id, bringUp: draft.bringUp && type !== 'rehab' })}
          options={TYPES.map((t) => ({ value: t, title: GOAL_DEFAULTS[t].label, detail: GOAL_DEFAULTS[t].description }))}
        />
        {rehab ? (
          <p>The app won’t push this muscle and won’t say you’re behind. Put your clinician’s limits in a rehab plan, under Body.</p>
        ) : (
          <>
            <div className={styles.pair}>
              <NumberField label="Sets a week, from" whole min={0} max={60} value={draft.setsMin} onChange={(setsMin) => change({ setsMin })} />
              <NumberField label="to" whole min={1} max={60} value={draft.setsMax} onChange={(setsMax) => change({ setsMax })} />
              <NumberField label="Reps, from" whole min={1} max={100} value={draft.repMin} onChange={(repMin) => change({ repMin })} />
              <NumberField label="to" whole min={1} max={100} value={draft.repMax} onChange={(repMax) => change({ repMax })} />
            </div>
            <Select
              label="Rest between sets"
              value={String(draft.restSec)}
              onChange={(v) => change({ restSec: Number(v) })}
              options={[...new Set([...RESTS, draft.restSec])].sort((a, b) => a - b).map((s) => ({ value: String(s), label: restText(s) }))}
            />
            <Switch label="Bring this up" detail="Puts it first in what to work on and asks for a few more sets." checked={draft.bringUp} onChange={(bringUp) => change({ bringUp })} />
            {problem && <p role="alert">{problem}</p>}
          </>
        )}
      </div>
    </Sheet>
  );
}
