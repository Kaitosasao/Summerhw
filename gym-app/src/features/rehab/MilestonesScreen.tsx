import { Plus } from 'lucide-react';
import { useState } from 'react';
import { LineChart } from '@/charts';
import { deleteMilestone, saveMilestone } from '@/data/rehab';
import { useMilestones, usePlans } from '@/data/stores';
import { dayKey, formatDay } from '@/domain/dates';
import { newId } from '@/domain/ids';
import { MILESTONES } from '@/domain/rehab';
import { milestoneName, symmetryText } from '@/domain/rehabSummary';
import type { Milestone, MilestoneKind, RehabPlan } from '@/domain/types';
import { formatNumber } from '@/domain/units';
import { attempt, Button, Card, DateField, EmptyState, List, Notice, NumberField, Row, Screen, Section, Segmented, Select, Sheet, TextField } from '@/ui';
import styles from './Rehab.module.css';

const withUnit = (v: number, unit: string) => `${formatNumber(v, 1)}${unit === '°' ? '°' : unit ? ` ${unit}` : ''}`;

export function MilestonesScreen({ planId }: { planId: string }) {
  const plan = usePlans().find((p) => p.id === planId);
  const all = useMilestones();
  const [editing, setEditing] = useState<Milestone | 'new' | null>(null);
  if (!plan) return <Screen title="Measurements" back="/rehab"><EmptyState title="This plan was deleted" /></Screen>;
  const mine = (all ?? []).filter((m) => m.planId === planId);
  const groups = [...new Set(mine.map(milestoneName))].map((name) => ({ name, items: mine.filter((m) => milestoneName(m) === name) }));
  return (
    <Screen title="Measurements" back="/rehab" footer={<Button variant="primary" full icon={<Plus size={18} aria-hidden />} onClick={() => setEditing('new')}>Add a measurement</Button>}>
      <Notice>Numbers from tests, left against right. The app doesn’t say if they’re good enough: your clinician decides.</Notice>
      {groups.map(({ name, items }) => {
        const unit = items.at(-1)?.unit ?? '';
        const side = (key: 'left' | 'right') => items.filter((m) => m.unit === unit).flatMap((m) => (m[key] === null ? [] : [{ day: m.day, value: m[key] }]));
        const [left, right] = [side('left'), side('right')];
        return (
          <Section key={name} title={name}>
            {left.length + right.length > 2 && (
              <Card>
                <LineChart label={name} height={160} format={(v) => withUnit(v, unit)} axisFormat={(v) => formatNumber(v, 1)} series={[{ name: 'Left', slot: 1 as const, points: left }, { name: 'Right', slot: 2 as const, points: right }].filter((s) => s.points.length > 0)} />
              </Card>
            )}
            <List>
              {[...items].reverse().map((m) => (
                <Row
                  key={m.id}
                  title={[m.left !== null && `Left ${withUnit(m.left, m.unit)}`, m.right !== null && `Right ${withUnit(m.right, m.unit)}`].filter(Boolean).join(', ')}
                  detail={[symmetryText(m, plan), m.source === 'self' ? 'Measured yourself' : 'By your clinician', m.note].filter(Boolean).join(' · ')}
                  value={formatDay(m.day, 'short')}
                  onClick={() => setEditing(m)}
                />
              ))}
            </List>
          </Section>
        );
      })}
      {all && mine.length === 0 && <EmptyState title="Nothing measured yet">Ask your clinician for the numbers of each test, for both sides.</EmptyState>}
      {editing && <Editor key={editing === 'new' ? 'new' : editing.id} plan={plan} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Screen>
  );
}

function Editor({ plan, item, onClose }: { plan: RehabPlan; item: Milestone | null; onClose: () => void }) {
  const [d, setD] = useState<Milestone>(
    item ?? { id: newId(), planId: plan.id, day: dayKey(), kind: 'flexion', customName: null, unit: MILESTONES.flexion.unit, left: null, right: null, source: 'clinician', note: '', updatedAt: 0 },
  );
  const change = (c: Partial<Milestone>) => setD((old) => ({ ...old, ...c }));
  const info = MILESTONES[d.kind];
  const ready = (d.left !== null || d.right !== null) && (d.kind !== 'custom' || Boolean(d.customName?.trim()));
  const run = (work: () => Promise<void>) => void attempt('Couldn’t save that.', async () => { await work(); onClose(); });
  return (
    <Sheet open size="full" onClose={onClose} title={item ? 'Change measurement' : 'Add a measurement'} footer={<Button variant="primary" full disabled={!ready} onClick={() => run(() => saveMilestone({ ...d, customName: d.kind === 'custom' ? (d.customName ?? '').trim() : null, note: d.note.trim() }))}>Save</Button>}>
      <div className={styles.form}>
        <Select<MilestoneKind> label="What was measured?" value={d.kind} onChange={(kind) => change({ kind, unit: MILESTONES[kind].unit })} options={(Object.keys(MILESTONES) as MilestoneKind[]).map((k) => ({ value: k, label: MILESTONES[k].name }))} hint={info.hint || undefined} />
        {d.kind === 'custom' && <TextField label="Name" value={d.customName ?? ''} onChange={(customName) => change({ customName })} maxLength={40} />}
        <div className={styles.pair}>
          <NumberField label="Left" unit={d.unit} min={-30} max={9999} value={d.left} onChange={(left) => change({ left })} />
          <NumberField label="Right" unit={d.unit} min={-30} max={9999} value={d.right} onChange={(right) => change({ right })} />
        </div>
        {d.unit !== '°' && <TextField label="Unit" value={d.unit} onChange={(unit) => change({ unit })} maxLength={8} autoCapitalize="none" />}
        <DateField label="Day" value={d.day} max={dayKey()} onChange={(day) => day && change({ day })} />
        <Segmented label="Who measured it" value={d.source} onChange={(source) => change({ source })} options={[{ value: 'clinician', label: 'My clinician' }, { value: 'self', label: 'Me' }]} />
        <TextField label="Note" value={d.note} onChange={(note) => change({ note })} maxLength={200} />
        {item && <Button variant="danger" full onClick={() => run(() => deleteMilestone(item.id))}>Delete</Button>}
      </div>
    </Sheet>
  );
}
