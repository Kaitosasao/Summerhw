import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { navigate } from '@/app/router';
import { APP_NAME } from '@/config';
import { setGoals } from '@/data/goals';
import { addProgram } from '@/data/routines';
import { updateSettings } from '@/data/settings';
import { useRoutines, useSettings } from '@/data/stores';
import { dayKey } from '@/domain/dates';
import { GOAL_DEFAULTS } from '@/domain/defaults';
import { makeGoal } from '@/domain/goals';
import { MUSCLE_REGION, REGION_NAMES, REGIONS } from '@/domain/muscles';
import { withUnits } from '@/domain/settings';
import { MUSCLES, type GoalType, type Region } from '@/domain/types';
import { DISCLAIMER } from '@/features/rehab/Disclaimer';
import { PROGRAMS } from '@/library/programs';
import { attempt, Button, Card, Checkbox, IconButton, OptionCards, Screen, Segmented, Select, Switch, WeekBarbell } from '@/ui';
import styles from './Welcome.module.css';

const STEPS = ['hello', 'units', 'goals', 'program'] as const;
type Step = (typeof STEPS)[number];

const START_GOALS: Record<Region, GoalType> = { upper: 'general', core: 'general', lower: 'general' };

/** The program that fits the goals best. Nothing heavy is suggested for someone in rehab. */
export function suggestedProgram(goals: Record<Region, GoalType>, rehab: boolean): string | null {
  if (rehab) return null;
  if (goals.lower === 'strength' && goals.upper === 'strength') return 'strength-3';
  if (goals.upper === 'hypertrophy' || goals.lower === 'hypertrophy') return 'upper-lower-4';
  return 'full-body-3';
}

/** First time opening the app: four short steps, all changeable later. */
export function Welcome() {
  const settings = useSettings();
  const routines = useRoutines();
  const [step, setStep] = useState<Step>('hello');
  const [agreed, setAgreed] = useState(false);
  const [goals, setGoalTypes] = useState(START_GOALS);
  const [rehab, setRehab] = useState(settings.rehabEnabled);
  const [program, setProgram] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const at = STEPS.indexOf(step);

  const next = () => {
    if (step === 'goals' && program === null) setProgram(suggestedProgram(goals, rehab) ?? 'none');
    setStep(STEPS[at + 1] as Step);
  };

  const finish = async () => {
    setBusy(true);
    await attempt('Couldn’t save your choices.', async () => {
      const today = dayKey();
      await setGoals(MUSCLES.map((m) => makeGoal(m, goals[MUSCLE_REGION[m]], today)));
      const chosen = PROGRAMS.find((p) => p.id === program);
      if (chosen && !routines.some((r) => r.programId === chosen.id)) await addProgram(chosen);
      navigate(rehab ? '/rehab' : '/', { replace: true });
      await updateSettings({ rehabEnabled: rehab, onboardedAt: Date.now() });
    });
    setBusy(false);
  };

  const restore = async () => {
    navigate('/settings/backup', { replace: true });
    await attempt('Couldn’t open that.', () => updateSettings({ onboardedAt: Date.now() }));
  };

  const goalOptions = (['hypertrophy', 'strength', 'general', ...(rehab ? (['rehab'] as const) : [])] as GoalType[]).map(
    (g) => ({ value: g, label: GOAL_DEFAULTS[g].label }),
  );

  return (
    <Screen
      title={step === 'hello' ? `Welcome to ${APP_NAME}` : 'Set up'}
      heading={
        <div className={styles.top}>
          {at > 0 && (
            <IconButton label="Back" onClick={() => setStep(STEPS[at - 1] as Step)}>
              <ArrowLeft size={22} aria-hidden />
            </IconButton>
          )}
          <span className={styles.dots} role="img" aria-label={`Step ${at + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => (
              <i key={s} data-on={i <= at || undefined} />
            ))}
          </span>
        </div>
      }
      footer={
        <div className={styles.footer}>
          {step === 'program' ? (
            <Button variant="primary" size="l" full busy={busy} onClick={() => void finish()}>
              {rehab ? 'Next: your rehab plan' : 'Start using the app'}
            </Button>
          ) : (
            <Button variant="primary" size="l" full disabled={step === 'hello' && !agreed} onClick={next}>
              Next
            </Button>
          )}
          {step === 'hello' && (
            <Button variant="quiet" full disabled={!agreed} onClick={() => void restore()}>
              I have a backup or a Strong file
            </Button>
          )}
        </div>
      }
    >
      {step === 'hello' && (
        <>
          <div className={styles.art}>
            <WeekBarbell done={4} planned={4} />
          </div>
          <h1 className={`display ${styles.title}`}>Welcome to {APP_NAME}</h1>
          <ul className={styles.points}>
            <li>
              <b>Log fast.</b> Last time’s numbers are already filled in. One tap logs a set.
            </li>
            <li>
              <b>Know what’s next.</b> The app suggests a weight and always says why.
            </li>
            <li>
              <b>Yours only.</b> No account, no server, no ads. Everything stays on this phone.
            </li>
          </ul>
          <div className={styles.small}>{DISCLAIMER}</div>
          <Checkbox label="I understand" checked={agreed} onChange={setAgreed} />
        </>
      )}

      {step === 'units' && (
        <>
          <h1 className={`display ${styles.title}`}>How do you count?</h1>
          <div className={styles.group}>
            <p className={styles.label}>Weights</p>
            <Segmented
              label="Weights"
              value={settings.units}
              onChange={(units) => void attempt('Couldn’t save that.', () => updateSettings((s) => withUnits(s, units)))}
              options={[
                { value: 'metric', label: 'Kilograms' },
                { value: 'imperial', label: 'Pounds' },
              ]}
            />
          </div>
          <div className={styles.group}>
            <p className={styles.label}>How close to failure you went</p>
            <OptionCards
              label="How close to failure you went"
              value={settings.effortScale}
              onChange={(effortScale) => void attempt('Couldn’t save that.', () => updateSettings({ effortScale }))}
              options={[
                {
                  value: 'rir',
                  title: 'Reps left (RIR)',
                  detail: 'How many more you could have done. RIR 2 means two left in the tank.',
                },
                { value: 'rpe', title: 'Effort out of 10 (RPE)', detail: 'RPE 10 is all out. RPE 8 means two reps left.' },
              ]}
            />
            <p className={styles.hint}>Rating a set is always optional.</p>
          </div>
        </>
      )}

      {step === 'goals' && (
        <>
          <h1 className={`display ${styles.title}`}>What do you want?</h1>
          <p className={styles.lead}>
            It can be different per body part. This sets how many sets, reps and how much rest the app aims for.
          </p>
          {REGIONS.map((region) => (
            <Select
              key={region}
              label={REGION_NAMES[region]}
              value={goals[region]}
              onChange={(type) => setGoalTypes({ ...goals, [region]: type })}
              options={goalOptions}
              hint={GOAL_DEFAULTS[goals[region]].description}
            />
          ))}
          <Card><Switch
            label="I’m recovering from an injury or surgery"
            detail="Adds a rehab plan with the limits your clinician gave you. The app then never suggests going past them."
            checked={rehab}
            onChange={(on) => {
              setRehab(on);
              setProgram(null);
              if (!on) {
                setGoalTypes(
                  Object.fromEntries(
                    REGIONS.map((r) => [r, goals[r] === 'rehab' ? 'general' : goals[r]]),
                  ) as Record<Region, GoalType>,
                );
              }
            }}
          /></Card>
          <p className={styles.hint}>You can fine-tune every single muscle later under Progress.</p>
        </>
      )}

      {step === 'program' && (
        <>
          <h1 className={`display ${styles.title}`}>Start with a program?</h1>
          <p className={styles.lead}>
            {rehab
              ? 'These programs weren’t made for injuries. Check the exercises with your clinician first, or build your own.'
              : 'It becomes your own copy, so change anything you like.'}
          </p>
          <OptionCards
            label="Program"
            value={program}
            onChange={setProgram}
            options={[
              { value: 'none', title: 'No program', detail: 'I’ll make my own routines or log as I go.' },
              ...PROGRAMS.map((p) => ({ value: p.id, title: p.name, detail: p.summary })),
            ]}
          />
        </>
      )}
    </Screen>
  );
}
