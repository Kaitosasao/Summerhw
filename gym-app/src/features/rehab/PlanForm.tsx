import { useState } from 'react';
import type { RehabPlan } from '@/domain/types';
import { DateField, MusclePicker, Section, Segmented, TextField } from '@/ui';
import styles from './Rehab.module.css';

export type PlanDraft = Pick<RehabPlan, 'injury' | 'side' | 'muscles' | 'surgeryDay' | 'clinicianName' | 'clinicianContact' | 'nextReviewDay'>;

export const EMPTY_PLAN: PlanDraft = { injury: '', side: null, muscles: [], surgeryDay: null, clinicianName: '', clinicianContact: '', nextReviewDay: null };

export function usePlanDraft(start: PlanDraft) {
  const [draft, setDraft] = useState(start);
  return { draft, change: (c: Partial<PlanDraft>) => setDraft((d) => ({ ...d, ...c })) };
}

export function PlanForm({ draft, change }: ReturnType<typeof usePlanDraft>) {
  return (
    <div className={styles.form}>
      <TextField label="What are you recovering from?" placeholder="For example: shoulder, or knee surgery" value={draft.injury} onChange={(injury) => change({ injury })} maxLength={80} />
      <div>
        <p className={styles.label}>Which side?</p>
        <Segmented label="Which side" value={draft.side ?? 'none'} onChange={(s) => change({ side: s === 'none' ? null : s })} options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }, { value: 'none', label: 'Both or neither' }]} />
      </div>
      <Section title="Muscles around it" hint="The app never suggests going heavier on these until your clinician says you may decide that yourself.">
        <MusclePicker label="Muscles around it" value={draft.muscles} onChange={(muscles) => change({ muscles })} />
      </Section>
      <DateField label="Day of the surgery (if any)" value={draft.surgeryDay ?? ''} onChange={(d) => change({ surgeryDay: d || null })} />
      <TextField label="Clinician" placeholder="Name or practice" value={draft.clinicianName} onChange={(clinicianName) => change({ clinicianName })} maxLength={80} />
      <TextField label="How to reach them" placeholder="Phone number or email" value={draft.clinicianContact} onChange={(clinicianContact) => change({ clinicianContact })} maxLength={120} />
      <DateField label="Next visit or review" value={draft.nextReviewDay ?? ''} onChange={(d) => change({ nextReviewDay: d || null })} />
    </div>
  );
}
