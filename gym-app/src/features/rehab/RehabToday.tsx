import { HeartHandshake } from 'lucide-react';
import { useCheckIns, usePlans, useSettings } from '@/data/stores';
import { daysBetween, formatDay } from '@/domain/dates';
import { currentPhase, isPhaseOverdue } from '@/domain/rehab';
import { List, Notice, Row, useToday } from '@/ui';
import { OpenFlags } from './Flags';

/** What today's rehab asks for. Shows nothing without an active plan. */
export function RehabToday() {
  const { rehabEnabled } = useSettings();
  const plans = usePlans().filter((p) => p.status === 'active');
  const checkIns = useCheckIns();
  const today = useToday();
  return (
    <>
      <OpenFlags />
      {rehabEnabled && checkIns && plans.map((plan) => {
        const phase = currentPhase(plan);
        const done = checkIns.find((c) => c.planId === plan.id && c.day === today);
        const review = plan.nextReviewDay ? daysBetween(today, plan.nextReviewDay) : null;
        const reviewText =
          review === null || review > 7 ? '' : review < 0 ? 'Your clinician review date has passed' : review === 0 ? 'Clinician review today' : `Clinician review ${formatDay(plan.nextReviewDay as string, 'medium')}`;
        const pain = done?.pain ?? null;
        const sore = pain !== null && phase !== null && pain >= phase.painStop;
        return (
          <div key={plan.id} style={{ display: 'contents' }}>
            {sore && (
              <Notice tone="stop" title={`Pain ${pain} is at your stop level`}>
                Your plan says to stop at {phase.painStop}. Don’t train this area today, and ask your care team if it doesn’t settle.
              </Notice>
            )}
            <List>
              <Row
                to={done ? '/rehab' : `/rehab/check-in?plan=${plan.id}`}
                icon={<HeartHandshake size={20} />}
                title={done ? 'Rehab' : 'Rehab check-in'}
                detail={[done ? 'Checked in today' : 'How does it feel today?', reviewText, phase && isPhaseOverdue(phase, today) ? 'Planned end of this phase has passed' : ''].filter(Boolean).join(' · ')}
              />
            </List>
          </div>
        );
      })}
    </>
  );
}
