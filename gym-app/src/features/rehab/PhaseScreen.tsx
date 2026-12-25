import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useExercises, usePlans, useSettings } from '@/data/stores';
import { dayKey, formatDay } from '@/domain/dates';
import { exerciseOr } from '@/domain/exercises';
import { describeLimit } from '@/domain/rehab';
import { describePrescription } from '@/domain/rehabSummary';
import type { RehabLimit, RehabPhase, RehabPlan, RehabPrescription } from '@/domain/types';
import { Button, Card, confirm, DateField, EmptyState, goBack, List, Notice, Row, Screen, Section, Sheet, Stepper, Switch, TextArea, TextField, toast } from '@/ui';
import { LimitSheet } from './LimitSheet';
import { PrescriptionSheet } from './PrescriptionSheet';
import styles from './Rehab.module.css';
import { changePhase, savePlan } from './save';

export function PhaseScreen({ id }: { id: string }) {
  const plan = usePlans().find((p) => p.phases.some((x) => x.id === id));
  const phase = plan?.phases.find((p) => p.id === id);
  if (!plan || !phase) return <Screen title="Phase" back="/rehab"><EmptyState title="This phase was deleted" /></Screen>;
  return <Loaded plan={plan} phase={phase} />;
}

function Loaded({ plan, phase }: { plan: RehabPlan; phase: RehabPhase }) {
  const exercises = useExercises();
  const { units } = useSettings();
  const [limit, setLimit] = useState<RehabLimit | 'new' | null>(null);
  const [item, setItem] = useState<RehabPrescription | 'new' | null>(null);
  const [details, setDetails] = useState(false);
  const current = plan.currentPhaseId === phase.id;
  const nameOf = (id: string) => exerciseOr(exercises, id).name;
  const save = (change: (p: RehabPhase) => RehabPhase, summary: string) => savePlan(plan.id, changePhase(phase.id, change), `${phase.name}: ${summary}`);
  const limitText = (l: RehabLimit) => describeLimit(l, nameOf, units);
  const itemText = (p: RehabPrescription) => describePrescription(p, nameOf(p.exerciseId), units);

  const saveLimit = async (l: RehabLimit) => {
    const old = phase.limits.find((x) => x.id === l.id);
    const text = old ? `limit changed from “${limitText(old)}” to “${limitText(l)}”` : `limit added, “${limitText(l)}”`;
    if (await save((p) => ({ ...p, limits: old ? p.limits.map((x) => (x.id === l.id ? l : x)) : [...p.limits, l] }), text)) setLimit(null);
  };
  const removeLimit = async (l: RehabLimit) => {
    if (await save((p) => ({ ...p, limits: p.limits.filter((x) => x.id !== l.id) }), `limit removed, “${limitText(l)}”`)) setLimit(null);
  };
  const saveItem = async (i: RehabPrescription) => {
    const old = phase.prescriptions.find((x) => x.id === i.id);
    const text = old ? `exercise changed from “${itemText(old)}” to “${itemText(i)}”` : `exercise added, “${itemText(i)}”`;
    if (await save((p) => ({ ...p, prescriptions: old ? p.prescriptions.map((x) => (x.id === i.id ? i : x)) : [...p.prescriptions, i] }), text)) setItem(null);
  };
  const removeItem = async (i: RehabPrescription) => {
    if (await save((p) => ({ ...p, prescriptions: p.prescriptions.filter((x) => x.id !== i.id) }), `exercise removed, “${itemText(i)}”`)) setItem(null);
  };
  const approve = async () => {
    if (await save((p) => ({ ...p, approvedOn: dayKey() }), 'confirmed by the clinician')) toast('Phase confirmed.');
  };
  const remove = async () => {
    if (!(await confirm({ title: `Delete “${phase.name}”?`, body: 'Its limits and exercises go too. Your history stays.', action: 'Delete phase', danger: true }))) return;
    if (await savePlan(plan.id, (p) => ({ ...p, phases: p.phases.filter((x) => x.id !== phase.id) }), `Phase deleted: ${phase.name}`)) goBack('/rehab');
  };

  return (
    <Screen title={phase.name} back="/rehab" footer={<Button variant="primary" full onClick={() => goBack('/rehab')}>Done</Button>}>
      {phase.approvedOn === null ? (
        <Notice tone="caution" title="Not confirmed by your clinician yet" action={current && <Button size="s" variant="primary" onClick={() => void approve()}>My clinician confirmed this</Button>}>
          {current ? 'Limits already work. The exercises count once your clinician has agreed with them.' : 'You confirm it when you move to this phase.'}
        </Notice>
      ) : (
        <Notice tone="good">Confirmed by your clinician on {formatDay(phase.approvedOn, 'numeric')}.</Notice>
      )}
      <Section title="Limits" hint="Only what your clinician told you. The app warns you before you go past them.">
        {phase.limits.length > 0 && <List>{phase.limits.map((l) => <Row key={l.id} title={limitText(l)} onClick={() => setLimit(l)} />)}</List>}
        <Button full icon={<Plus size={18} aria-hidden />} onClick={() => setLimit('new')}>Add a limit</Button>
      </Section>
      <Section title="Exercises from your clinician">
        {phase.prescriptions.length > 0 && <List>{phase.prescriptions.map((p) => <Row key={p.id} title={itemText(p)} onClick={() => setItem(p)} />)}</List>}
        <Button full icon={<Plus size={18} aria-hidden />} onClick={() => setItem('new')}>Add an exercise</Button>
      </Section>
      <Section title="Rules">
        <Card>
          <p className={styles.label}>Stop at this much pain</p>
          <Stepper label="Stop at pain level" min={1} max={10} value={phase.painStop} onChange={(v) => void save((p) => ({ ...p, painStop: v }), `pain stop level changed from ${phase.painStop} to ${v}`)} format={(v) => `${v} of 10`} />
          <p className={styles.quiet}>4 is only a cautious start. Use the number your clinician gave you.</p>
          <Switch
            label="I may add weight myself"
            detail="Only if your clinician said so. Until then the app repeats your weights and never suggests more for these muscles."
            checked={phase.selfProgress}
            onChange={(v) => void save((p) => ({ ...p, selfProgress: v }), v ? 'may add weight alone' : 'may no longer add weight alone')}
          />
        </Card>
      </Section>
      <Section title="Details">
        <List>
          <Row title="Name, dates and note" detail={[phase.startDay && `From ${formatDay(phase.startDay, 'medium')}`, phase.endDay && `planned until ${formatDay(phase.endDay, 'medium')}`, phase.note].filter(Boolean).join(', ') || 'No dates yet'} onClick={() => setDetails(true)} />
        </List>
        {!current && <Button variant="danger" full onClick={() => void remove()}>Delete phase</Button>}
      </Section>
      {limit && <LimitSheet key={limit === 'new' ? 'new' : limit.id} limit={limit === 'new' ? null : limit} onClose={() => setLimit(null)} onSave={(l) => void saveLimit(l)} onRemove={limit === 'new' ? undefined : () => void removeLimit(limit)} />}
      {item && <PrescriptionSheet key={item === 'new' ? 'new' : item.id} item={item === 'new' ? null : item} onClose={() => setItem(null)} onSave={(i) => void saveItem(i)} onRemove={item === 'new' ? undefined : () => void removeItem(item)} />}
      {details && <Details phase={phase} onClose={() => setDetails(false)} onSave={async (c) => { if (await save((p) => ({ ...p, ...c }), 'name, dates or note changed')) setDetails(false); }} />}
    </Screen>
  );
}

type DetailFields = Pick<RehabPhase, 'name' | 'startDay' | 'endDay' | 'note'>;

function Details({ phase, onClose, onSave }: { phase: RehabPhase; onClose: () => void; onSave: (c: DetailFields) => Promise<void> }) {
  const [d, setD] = useState<DetailFields>({ name: phase.name, startDay: phase.startDay, endDay: phase.endDay, note: phase.note });
  const wrong = d.startDay !== null && d.endDay !== null && d.endDay < d.startDay;
  return (
    <Sheet open onClose={onClose} title="Phase details" footer={<Button variant="primary" full disabled={!d.name.trim() || wrong} onClick={() => void onSave({ ...d, name: d.name.trim(), note: d.note.trim() })}>Save</Button>}>
      <div className={styles.form}>
        <TextField label="Name" value={d.name} onChange={(name) => setD({ ...d, name })} maxLength={60} />
        <div className={styles.pair}>
          <DateField label="Start" value={d.startDay ?? ''} onChange={(v) => setD({ ...d, startDay: v || null })} />
          <DateField label="Planned end" value={d.endDay ?? ''} onChange={(v) => setD({ ...d, endDay: v || null })} />
        </div>
        {wrong ? <p role="alert">The end is before the start.</p> : <p className={styles.quiet}>The plan never moves on by itself when a date passes.</p>}
        <TextArea label="Note" value={d.note} onChange={(note) => setD({ ...d, note })} maxLength={500} />
      </div>
    </Sheet>
  );
}
