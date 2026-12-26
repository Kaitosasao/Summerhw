import { Link2, Pencil, RefreshCw } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { LineChart } from '@/charts';
import { deleteGoogleData, saveManualDay } from '@/data/health';
import { updateSettings } from '@/data/settings';
import { useHealthDays, useSettings } from '@/data/stores';
import { addDays, dayKey, formatDay, formatTime, relativeDayInText } from '@/domain/dates';
import { average, HEALTH_METRICS, READINESS_TEXT, readinessOn, valuesBetween, type HealthMetric } from '@/domain/readiness';
import { rollingAverage } from '@/domain/trend';
import type { HealthDay } from '@/domain/types';
import { formatNumber } from '@/domain/units';
import { attempt, Button, Card, confirm, DateField, LinkButton, List, Notice, NumberField, Row, Screen, Section, Sheet, Stat, StatRow, toast, useToday } from '@/ui';
import styles from './Health.module.css';
import { forgetToken, takeSignInResult } from './signIn';
import { useSync } from './useSync';

const METRICS: HealthMetric[] = ['hrvMs', 'restingHr', 'sleepMin'];
const ABOUT: Record<HealthMetric, string> = {
  hrvMs: 'How much the time between heartbeats varies while you sleep. Lower than usual can mean your body is still busy recovering.',
  restingHr: 'Higher than usual can mean stress, illness or hard training.',
  sleepMin: 'Time asleep at night.',
};

export function HealthScreen() {
  const days = useHealthDays();
  const settings = useSettings();
  const today = useToday();
  const sync = useSync();
  const [editing, setEditing] = useState(false);
  // Coming back from Google: carry on where the user left off.
  const finishSignIn = useEffectEvent(() => {
    const result = takeSignInResult();
    if (result?.ok) void sync.fetchNow();
    else if (result) sync.setProblem(result.message);
  });
  useEffect(() => finishSignIn(), []);

  if (!days) return <Screen title="Health" back="/body"><span /></Screen>;
  const connected = settings.googleClientId !== '';
  const day = days.some((d) => d.day === today) ? today : addDays(today, -1);
  const readiness = readinessOn(days, day);
  const disconnect = async () => {
    if (!(await confirm({ title: 'Disconnect Google?', body: 'The app stops getting new data. You choose next what happens to the data it already has.', action: 'Disconnect' }))) return;
    const wipe = await confirm({ title: 'Also delete the data from Google?', body: 'Sleep, HRV, heart rate and weigh-ins that came from Google. What you typed in yourself stays.', action: 'Delete it', cancel: 'Keep it', danger: true });
    await attempt('Couldn’t disconnect.', async () => {
      forgetToken();
      await updateSettings({ googleClientId: '', lastHealthSyncAt: null });
      if (wipe) await deleteGoogleData();
      toast('Disconnected.');
    });
  };

  return (
    <Screen title="Health" back="/body">
      {connected ? (
        <Card>
          <p>
            {settings.lastHealthSyncAt
              ? `Last update ${relativeDayInText(dayKey(settings.lastHealthSyncAt), today)} at ${formatTime(settings.lastHealthSyncAt)}.`
              : 'No data yet. Tap below to sign in and get it.'}
          </p>
          <Button variant="primary" full busy={sync.busy} icon={<RefreshCw size={18} aria-hidden />} onClick={sync.run}>Get new data</Button>
          <p className={styles.quiet}>Google may ask you to sign in again. That’s normal: the app only gets access for an hour at a time.</p>
        </Card>
      ) : (
        <Card>
          <p>Get your sleep, HRV and heart rate from your Fitbit through Google Health. It’s free. Setting it up takes about 15 minutes, once, and is easiest on a computer.</p>
          <LinkButton to="/health/connect" variant="primary" full icon={<Link2 size={18} aria-hidden />}>Connect Fitbit data</LinkButton>
        </Card>
      )}
      {sync.problem && <Notice tone="caution" title="That didn’t work" action={connected && <LinkButton size="s" to="/health/connect">Open the steps</LinkButton>}>{sync.problem}</Notice>}

      {days.length > 0 && (
        <Section title={day === today ? 'Today' : 'Yesterday'}>
          <Card>
            <p><b>{READINESS_TEXT[readiness.level]}.</b> {readiness.reason}</p>
            <p className={styles.quiet}>Compared with your own last 28 days. It’s a trend, not a diagnosis, and it never changes your workout by itself.</p>
          </Card>
        </Section>
      )}
      {METRICS.map((m) => {
        const info = HEALTH_METRICS[m];
        const points = days.filter((d) => d[m] !== null && d.day >= addDays(today, -60)).map((d) => ({ day: d.day, value: d[m] as number }));
        if (points.length === 0) return null;
        const show = (v: number | null) => (v === null ? '–' : info.format(v));
        return (
          <Section key={m} title={info.name} hint={ABOUT[m]}>
            <Card>
              <StatRow>
                <Stat label={day === today ? 'Today' : 'Yesterday'} value={show(days.find((d) => d.day === day)?.[m] ?? null)} />
                <Stat label="7-day average" value={show(average(valuesBetween(days, m, addDays(today, -6), today)))} />
                <Stat label="28-day average" value={show(average(valuesBetween(days, m, addDays(today, -27), today)))} />
              </StatRow>
              {points.length > 1 && (
                <LineChart
                  label={`${info.name}, last 60 days`}
                  height={160}
                  format={info.format}
                  axisFormat={m === 'sleepMin' ? (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}` : (v) => formatNumber(v, 1)}
                  series={[{ name: 'Each day', look: 'dots', slot: 'quiet', points }, { name: '7-day average', slot: 1, points: rollingAverage(points) }]}
                />
              )}
            </Card>
          </Section>
        );
      })}
      <List>
        <Row icon={<Pencil size={20} />} title="Type in a day yourself" onClick={() => setEditing(true)} />
        {days.length > 0 && <Row to="/progress/recovery" title="Next to your training" />}
      </List>
      {connected && (
        <List>
          <Row to="/health/connect" title="Google settings" />
          <Row title="Disconnect" danger onClick={() => void disconnect()} />
        </List>
      )}
      {editing && <DaySheet days={days} onClose={() => setEditing(false)} />}
    </Screen>
  );
}

function DaySheet({ days, onClose }: { days: HealthDay[]; onClose: () => void }) {
  const [day, setDay] = useState(dayKey());
  return (
    <Sheet open onClose={onClose} title="Type in a day">
      <div className={styles.form}>
        <DateField label="Day" value={day} max={dayKey()} onChange={(d) => d && setDay(d)} />
        <DayForm key={day} day={day} old={days.find((d) => d.day === day)} onClose={onClose} />
      </div>
    </Sheet>
  );
}

function DayForm({ day, old, onClose }: { day: string; old: HealthDay | undefined; onClose: () => void }) {
  const slept = old?.sleepMin ?? null;
  const [restingHr, setRestingHr] = useState<number | null>(old?.restingHr ?? null);
  const [hrvMs, setHrv] = useState<number | null>(old?.hrvMs ?? null);
  const [hours, setHours] = useState<number | null>(slept === null ? null : Math.floor(slept / 60));
  const [minutes, setMinutes] = useState<number | null>(slept === null ? null : slept % 60);
  const sleepMin = hours === null && minutes === null ? null : (hours ?? 0) * 60 + (minutes ?? 0);
  const save = () =>
    void attempt('Couldn’t save that.', async () => {
      await saveManualDay(day, { restingHr, hrvMs, sleepMin });
      toast(`${formatDay(day, 'medium')} saved.`);
      onClose();
    });
  return (
    <>
      <div className={styles.pair}>
        <NumberField label="Slept" unit="h" whole min={0} max={23} value={hours} onChange={setHours} />
        <NumberField label="and" unit="min" whole min={0} max={59} value={minutes} onChange={setMinutes} />
        <NumberField label="Resting heart rate" unit="bpm" whole min={25} max={200} value={restingHr} onChange={setRestingHr} />
        <NumberField label="HRV" unit="ms" min={1} max={400} value={hrvMs} onChange={setHrv} />
      </div>
      <Button variant="primary" full onClick={save}>Save</Button>
    </>
  );
}
