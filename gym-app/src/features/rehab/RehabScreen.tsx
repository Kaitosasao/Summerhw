import { ClipboardCheck, FileText, History, MoreHorizontal, Pencil, Play, Plus, Ruler } from 'lucide-react';
import { LineChart } from '@/charts';
import { changePlan, deletePlan } from '@/data/rehab';
import { useCheckIns, useExercises, useFlags, usePlans, useSettings, useWorkouts } from '@/data/stores';
import { addDays, daysBetween, dayKey, formatDay, startOfWeek } from '@/domain/dates';
import { exerciseOr } from '@/domain/exercises';
import { newId } from '@/domain/ids';
import { currentPhase, describeLimit, followingPhase, isPhaseOverdue } from '@/domain/rehab';
import { describePrescription } from '@/domain/rehabSummary';
import { isDone } from '@/domain/sessions';
import type { RehabPhase, RehabPlan } from '@/domain/types';
import { start } from '@/features/workout/start';
import { attempt, Button, Card, confirm, EmptyState, LinkButton, List, Menu, navigate, Notice, Row, Screen, Section, SectionLink, Tag, toast, useToday } from '@/ui';
import { Disclaimer } from './Disclaimer';
import { OpenFlags } from './Flags';
import styles from './Rehab.module.css';
import { savePlan } from './save';

export function RehabScreen() {
  const plans = usePlans();
  const active = plans.filter((p) => p.status === 'active');
  const others = plans.filter((p) => p.status !== 'active');
  return (
    <Screen title="Rehab" back="/body">
      <OpenFlags />
      {active.length === 0 && (
        <EmptyState title="No active rehab plan" action={<LinkButton to="/rehab/new" variant="primary">Make a plan</LinkButton>}>
          Type in the limits and exercises your clinician gave you. The app warns you before you go past them, and never makes up its own.
        </EmptyState>
      )}
      {active.map((p) => <ActivePlan key={p.id} plan={p} />)}
      {others.length > 0 && (
        <Section title="Other plans">
          {others.map((p) => <OtherPlan key={p.id} plan={p} />)}
        </Section>
      )}
      {active.length > 0 && <LinkButton to="/rehab/new" full icon={<Plus size={18} aria-hidden />}>Add another plan</LinkButton>}
      <Disclaimer />
    </Screen>
  );
}

async function removePlan(plan: RehabPlan) {
  if (!(await confirm({ title: 'Delete this plan?', body: `“${plan.injury}” with all its limits, check-ins, measurements and history. This can’t be undone.`, action: 'Delete plan', danger: true }))) return;
  if (!(await confirm({ title: 'Really delete it?', action: 'Delete for good', cancel: 'Keep it', danger: true }))) return;
  await attempt('Couldn’t delete the plan.', async () => {
    await deletePlan(plan.id);
    toast('Plan deleted.');
  });
}

function OtherPlan({ plan }: { plan: RehabPlan }) {
  const resume = () =>
    void attempt('Couldn’t change the plan.', async () => {
      await changePlan(plan.id, (p) => ({ ...p, status: 'active' }), { actor: 'user', summary: 'Plan active again' });
      toast('Its limits apply again.');
    });
  return (
    <Card>
      <p><b>{plan.injury}</b> <Tag>{plan.status === 'paused' ? 'Paused' : 'Finished'}</Tag></p>
      <div className={styles.pair}>
        <Button onClick={resume}>Make active</Button>
        <LinkButton to={`/rehab/summary/${plan.id}`}>Summary</LinkButton>
      </div>
      <Button variant="danger" onClick={() => void removePlan(plan)}>Delete</Button>
    </Card>
  );
}

function ActivePlan({ plan }: { plan: RehabPlan }) {
  const exercises = useExercises();
  const checkIns = useCheckIns();
  const workouts = useWorkouts();
  const { units, weekStartsOn } = useSettings();
  const today = useToday();
  const phase = currentPhase(plan);
  const nameOf = (id: string) => exerciseOr(exercises, id).name;
  const mine = (checkIns ?? []).filter((c) => c.planId === plan.id);
  const done = mine.find((c) => c.day === today);
  const flags = useFlags();
  const warned = (flags ?? []).some((f) => f.planId === plan.id && f.handledAt === null);
  const sore = phase !== null && (done?.pain ?? 0) >= phase.painStop;
  const pain = mine.filter((c) => c.pain !== null && c.day >= addDays(today, -60)).map((c) => ({ day: c.day, value: c.pain as number, detail: c.note || undefined }));
  const review = plan.nextReviewDay === null ? null : daysBetween(today, plan.nextReviewDay);
  const week = startOfWeek(today, weekStartsOn);
  const timesDone = (id: string) => new Set((workouts ?? []).filter((w) => w.day >= week && w.entries.some((e) => e.exerciseId === id && e.sets.some(isDone))).map((w) => w.day)).size;

  const moveTo = async (next: RehabPhase) => {
    const day = dayKey();
    const ok = await savePlan(
      plan.id,
      (p) => ({ ...p, currentPhaseId: next.id, phases: p.phases.map((x) => (x.id === next.id ? { ...x, startDay: x.startDay !== null && x.startDay <= day ? x.startDay : day, approvedOn: day } : x)) }),
      `Moved from “${phase?.name ?? 'no phase'}” to “${next.name}”`,
    );
    if (ok) toast(`Now in ${next.name}.`);
  };
  const addPhase = async () => {
    const next = followingPhase(plan, newId);
    if (await savePlan(plan.id, (p) => ({ ...p, phases: [...p.phases, next] }), `Phase added: ${next.name}`)) navigate(`/rehab/phases/${next.id}`);
  };
  const setStatus = async (status: 'paused' | 'completed') => {
    if (await savePlan(plan.id, (p) => ({ ...p, status }), status === 'paused' ? 'Plan paused' : 'Plan finished')) toast(status === 'paused' ? 'Plan paused. Its limits don’t apply now.' : 'Plan finished.');
  };
  const train = () =>
    phase &&
    void start({
      name: 'Rehab',
      items: phase.prescriptions.map((p) => ({ id: newId(), exerciseId: p.exerciseId, sets: p.sets, repMin: p.repMin, repMax: p.repMax, seconds: p.seconds, targetRpe: null, restSec: p.restSec, method: null, note: p.note })),
    });

  return (
    <>
      <Section
        title={plan.injury}
        action={
          <Menu
            label="Plan options"
            title={plan.injury}
            icon={<MoreHorizontal size={20} aria-hidden />}
            items={[
              { label: 'Change details', icon: <Pencil size={20} />, onSelect: () => navigate(`/rehab/plans/${plan.id}`) },
              { label: 'Pause plan', detail: 'Its limits stop applying', onSelect: () => void setStatus('paused') },
              { label: 'Finish plan', detail: 'Your clinician says you’re done', onSelect: () => void setStatus('completed') },
            ]}
          />
        }
      >
        <Card>
          {plan.surgeryDay !== null && plan.surgeryDay <= today && <p className={styles.quiet}>Week {Math.floor(daysBetween(plan.surgeryDay, today) / 7) + 1} after surgery</p>}
          <p className={styles.big}>{phase?.name ?? 'No phase yet'}</p>
          {phase && isPhaseOverdue(phase, today) && <Notice tone="caution">The planned end was {formatDay(phase.endDay as string, 'medium')}. Stay in this phase until your clinician says otherwise.</Notice>}
          {phase && phase.approvedOn === null && <Notice tone="caution">Your clinician hasn’t confirmed this phase yet. Open it to confirm.</Notice>}
          {review !== null && review <= 7 && <Notice title={review < 0 ? 'Your review date has passed' : review === 0 ? 'Review today' : `Review in ${review} ${review === 1 ? 'day' : 'days'}`}>Bring the summary below, and update your limits afterwards.</Notice>}
          <LinkButton to={`/rehab/check-in?plan=${plan.id}`} variant={done ? 'secondary' : 'primary'} full>{done ? 'Change today’s check-in' : 'Check in for today'}</LinkButton>
        </Card>
      </Section>

      {phase && (
        <Section title="Limits now" action={<SectionLink to={`/rehab/phases/${phase.id}`}>Change</SectionLink>}>
          <Card>
            <ul className={styles.list}>
              {phase.limits.map((l) => <li key={l.id}>{describeLimit(l, nameOf, units)}</li>)}
              <li>Stop at pain {phase.painStop} of 10</li>
              <li>{phase.selfProgress && phase.approvedOn !== null ? 'You may add weight yourself, within the limits' : 'No extra weight unless your clinician says so'}</li>
            </ul>
          </Card>
        </Section>
      )}
      {phase && phase.prescriptions.length > 0 && (
        <Section title="Your rehab exercises">
          <List>
            {phase.prescriptions.map((p) => (
              <Row key={p.id} to={`/exercises/${p.exerciseId}`} title={describePrescription({ ...p, perWeek: null }, nameOf(p.exerciseId), units)} detail={p.perWeek === null ? undefined : `${timesDone(p.exerciseId)} of ${p.perWeek} days this week`} noChevron />
            ))}
          </List>
          <Button full variant="primary" icon={<Play size={18} aria-hidden />} disabled={phase.approvedOn === null || warned || sore} onClick={train}>Start rehab workout</Button>
          {(warned || sore) && <p className={styles.quiet}>{warned ? 'Contact your care team about the warning at the top first.' : `Not today: your pain is at or over ${phase.painStop}, where your plan says to stop.`}</p>}
        </Section>
      )}
      {pain.length > 1 && phase && (
        <Section title="Pain, last 60 days">
          <Card>
            <LineChart label="Pain from 0 to 10" fromZero height={160} format={(v) => `${v} of 10`} axisFormat={(v) => String(v)} reference={{ value: phase.painStop, label: 'Stop level' }} series={[{ name: 'Pain', points: pain }]} />
          </Card>
        </Section>
      )}
      <Section title="Phases">
        <List>
          {plan.phases.map((p) => (
            <Row key={p.id} to={`/rehab/phases/${p.id}`} title={<>{p.name} {p.id === phase?.id && <Tag>Now</Tag>}</>} detail={[p.startDay && `From ${formatDay(p.startDay, 'medium')}`, p.endDay && `planned until ${formatDay(p.endDay, 'medium')}`].filter(Boolean).join(', ') || undefined} />
          ))}
        </List>
        {plan.phases.filter((p) => p.id !== phase?.id).map((p) => <Button key={p.id} full onClick={() => void moveTo(p)}>Move to {p.name}</Button>)}
        <Button full icon={<Plus size={18} aria-hidden />} onClick={() => void addPhase()}>Add a phase</Button>
      </Section>
      <List>
        <Row to={`/rehab/milestones/${plan.id}`} icon={<Ruler size={20} />} title="Measurements" detail="Bending, strength, hop: left against right" />
        <Row to={`/rehab/reviews/${plan.id}`} icon={<ClipboardCheck size={20} />} title="Clinician reviews" detail={plan.nextReviewDay ? `Next: ${formatDay(plan.nextReviewDay, 'medium')}` : undefined} />
        <Row to={`/rehab/history/${plan.id}`} icon={<History size={20} />} title="What changed and why" />
        <Row to={`/rehab/summary/${plan.id}`} icon={<FileText size={20} />} title="Summary for your clinician" />
      </List>
    </>
  );
}
