import { changePlan } from '@/data/rehab';
import { snapshot } from '@/data/live';
import { plansStore } from '@/data/stores';
import { planLoosenings } from '@/domain/rehab';
import type { RehabPhase, RehabPlan } from '@/domain/types';
import { askReason, attempt } from '@/ui';

/**
 * The only way the screens change a plan. If the change allows more than
 * before, the user has to say that their clinician agreed, and what they said.
 * Everything is written to the plan's history. Resolves to whether it was saved.
 */
export async function savePlan(planId: string, change: (plan: RehabPlan) => RehabPlan, summary: string): Promise<boolean> {
  const now = snapshot(plansStore).find((p) => p.id === planId);
  if (!now) return false;
  const looser = planLoosenings(now, change(now));
  let reason = '';
  if (looser.length > 0) {
    const answer = await askReason({
      title: 'Did your clinician agree?',
      body: looser.join(' '),
      label: 'What did they say?',
      placeholder: 'For example: agreed at the visit on Monday',
      action: 'Yes, they agreed',
      cancel: 'No, leave it',
    });
    if (answer === null) return false;
    reason = answer;
  }
  const saved = await attempt('Couldn’t save the plan.', () =>
    changePlan(planId, change, { actor: looser.length > 0 ? 'clinician' : 'user', summary, reason }),
  );
  return Boolean(saved);
}

export const changePhase =
  (phaseId: string, change: (phase: RehabPhase) => RehabPhase) =>
  (plan: RehabPlan): RehabPlan => ({ ...plan, phases: plan.phases.map((p) => (p.id === phaseId ? change(p) : p)) });
