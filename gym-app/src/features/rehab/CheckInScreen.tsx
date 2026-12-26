import { useState } from 'react';
import { checkInId, saveCheckIn } from '@/data/rehab';
import { useCheckIns, usePlans } from '@/data/stores';
import { dayKey } from '@/domain/dates';
import { currentPhase } from '@/domain/rehab';
import type { CheckIn, RehabPlan, Severity } from '@/domain/types';
import { attempt, Button, Card, DateField, EmptyState, navigate, Notice, ScaleField, Screen, Section, Segmented, Switch, TextArea, toast, useQueryState } from '@/ui';
import styles from './Rehab.module.css';

const LEVELS: { value: Severity; label: string }[] = [
  { value: 'none', label: 'None' }, { value: 'mild', label: 'Mild' }, { value: 'moderate', label: 'Some' }, { value: 'severe', label: 'Severe' },
];

export function CheckInScreen() {
  const plans = usePlans();
  const checkIns = useCheckIns();
  const [planId] = useQueryState('plan', '');
  const [day, setDay] = useState(dayKey());
  const plan = plans.find((p) => p.id === planId) ?? plans.find((p) => p.status === 'active');
  if (!plan) return <Screen title="Check-in" back="/rehab"><EmptyState title="Make a rehab plan first" /></Screen>;
  if (!checkIns) return <Screen title="Check-in" back="/rehab"><span /></Screen>;
  const known = checkIns.find((c) => c.planId === plan.id && c.day === day);
  return <Form key={`${plan.id}${day}`} plan={plan} day={day} setDay={setDay} known={known} />;
}

function Form({ plan, day, setDay, known }: { plan: RehabPlan; day: string; setDay: (d: string) => void; known: CheckIn | undefined }) {
  const [d, setD] = useState<CheckIn>(
    known ?? { id: checkInId(plan.id, day), planId: plan.id, day, pain: null, swelling: null, stiffness: null, givingWay: false, locking: false, newInjury: false, sleepQuality: null, note: '', updatedAt: 0 },
  );
  const [busy, setBusy] = useState(false);
  const change = (c: Partial<CheckIn>) => setD((old) => ({ ...old, ...c }));
  const stop = currentPhase(plan)?.painStop ?? null;
  const save = async () => {
    setBusy(true);
    const flags = await attempt('Couldn’t save the check-in.', () => saveCheckIn({ ...d, note: d.note.trim() }));
    setBusy(false);
    if (!flags) return;
    navigate('/rehab', { replace: true });
    if (flags.length === 0) toast('Check-in saved.');
  };
  return (
    <Screen title="Check-in" back="/rehab" footer={<Button variant="primary" size="l" full busy={busy} disabled={d.pain === null} onClick={() => void save()}>{d.pain === null ? 'Choose a pain level' : 'Save check-in'}</Button>}>
      <DateField label="Day" value={day} max={dayKey()} onChange={(v) => v && setDay(v)} />
      <Card>
        <ScaleField label="Worst pain in the last day" low="None" high="Worst" value={d.pain} onChange={(pain) => change({ pain })} />
        {d.pain !== null && stop !== null && d.pain >= stop && <Notice tone="stop" title={`Your plan says stop at ${stop}`}>Don’t train this area today. Contact your care team if it’s new or doesn’t settle.</Notice>}
        <div>
          <p className={styles.label}>Swelling</p>
          <Segmented<Severity | ''> label="Swelling" value={d.swelling ?? ''} onChange={(v) => v && change({ swelling: v })} options={LEVELS} />
        </div>
        <div>
          <p className={styles.label}>Stiffness</p>
          <Segmented<Severity | ''> label="Stiffness" value={d.stiffness ?? ''} onChange={(v) => v && change({ stiffness: v })} options={LEVELS} />
        </div>
      </Card>
      <Section title="Did any of this happen?">
        <Card>
          <Switch label="The joint gave way" checked={d.givingWay ?? false} onChange={(givingWay) => change({ givingWay })} />
          <Switch label="It locked or got stuck" checked={d.locking ?? false} onChange={(locking) => change({ locking })} />
          <Switch label="A new injury" checked={d.newInjury ?? false} onChange={(newInjury) => change({ newInjury })} />
        </Card>
      </Section>
      <Card>
        <div>
          <p className={styles.label}>How did you sleep?</p>
          <Segmented<string> label="Sleep" value={d.sleepQuality === null ? '' : String(d.sleepQuality)} onChange={(v) => change({ sleepQuality: Number(v) })} options={['1', '2', '3', '4', '5'].map((v) => ({ value: v, label: v }))} />
          <p className={styles.quiet} style={{ marginTop: 6 }}>1 is very badly, 5 is very well.</p>
        </div>
        <TextArea label="Note" value={d.note} onChange={(note) => change({ note })} maxLength={500} placeholder="What did you do? What helped?" />
      </Card>
    </Screen>
  );
}
