import { useState } from 'react';
import { createPlan } from '@/data/rehab';
import { updateSettings } from '@/data/settings';
import { usePlans } from '@/data/stores';
import { listMuscles } from '@/domain/attention';
import { dayKey } from '@/domain/dates';
import { newId } from '@/domain/ids';
import { followingPhase } from '@/domain/rehab';
import type { RehabPlan } from '@/domain/types';
import { attempt, Button, EmptyState, goBack, navigate, Screen } from '@/ui';
import { Disclaimer } from './Disclaimer';
import { EMPTY_PLAN, PlanForm, usePlanDraft } from './PlanForm';
import { savePlan } from './save';

export function NewPlanScreen() {
  const form = usePlanDraft(EMPTY_PLAN);
  const { draft } = form;
  const [busy, setBusy] = useState(false);
  const ready = draft.injury.trim() !== '' && draft.muscles.length > 0;
  const save = async () => {
    setBusy(true);
    const now = Date.now();
    const base: RehabPlan = { ...draft, injury: draft.injury.trim(), id: newId(), status: 'active', phases: [], currentPhaseId: null, createdAt: now, updatedAt: now };
    const phase = { ...followingPhase(base, newId), startDay: dayKey() };
    const plan = { ...base, phases: [phase], currentPhaseId: phase.id };
    const ok = await attempt('Couldn’t save the plan.', async () => {
      await createPlan(plan, { actor: 'user', summary: `Plan made: ${plan.injury}` });
      await updateSettings({ rehabEnabled: true });
      return true;
    });
    setBusy(false);
    if (ok) navigate(`/rehab/phases/${phase.id}`, { replace: true });
  };
  return (
    <Screen
      title="New rehab plan"
      back="/rehab"
      footer={<Button variant="primary" size="l" full busy={busy} disabled={!ready} onClick={() => void save()}>{ready ? 'Next: your limits' : 'Fill in the injury and muscles'}</Button>}
    >
      <Disclaimer />
      <PlanForm {...form} />
    </Screen>
  );
}

export function EditPlanScreen({ id }: { id: string }) {
  const plan = usePlans().find((p) => p.id === id);
  if (!plan) return <Screen title="Plan" back="/rehab"><EmptyState title="This plan was deleted" /></Screen>;
  return <EditPlan plan={plan} />;
}

function EditPlan({ plan }: { plan: RehabPlan }) {
  const form = usePlanDraft(plan);
  const { injury, side, muscles, surgeryDay, clinicianName, clinicianContact, nextReviewDay } = form.draft;
  const save = async () => {
    const draft = { injury: injury.trim(), side, muscles, surgeryDay, clinicianName, clinicianContact, nextReviewDay };
    const changed = muscles.length !== plan.muscles.length || muscles.some((m) => !plan.muscles.includes(m));
    if (await savePlan(plan.id, (p) => ({ ...p, ...draft }), changed ? `Covered muscles changed from “${listMuscles(plan.muscles)}” to “${listMuscles(muscles)}”` : 'Plan details changed')) goBack('/rehab');
  };
  return (
    <Screen title="Plan details" back="/rehab" footer={<Button variant="primary" size="l" full disabled={!injury.trim() || muscles.length === 0} onClick={() => void save()}>Save</Button>}>
      <PlanForm {...form} />
    </Screen>
  );
}
