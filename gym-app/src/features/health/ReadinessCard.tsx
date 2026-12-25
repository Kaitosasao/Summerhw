import { RefreshCw } from 'lucide-react';
import { useHealthDays, useSettings } from '@/data/stores';
import { addDays, relativeDayInText } from '@/domain/dates';
import { HEALTH_METRICS, READINESS_TEXT, readinessOn } from '@/domain/readiness';
import { Button, Card, Section, SectionLink, Stat, StatRow, useToday } from '@/ui';
import { useSync } from './useSync';

const SHORT = { hrvMs: 'HRV', restingHr: 'Resting HR', sleepMin: 'Sleep' } as const;

/** Resting heart rate, HRV and sleep next to the user's own normal. Shows nothing without data. */
export function ReadinessCard() {
  const days = useHealthDays();
  const today = useToday();
  const { googleClientId } = useSettings();
  const sync = useSync();
  if (!days || (days.length === 0 && !googleClientId)) return null;
  // In the morning there's often nothing for today yet.
  const day = days.some((d) => d.day === today) ? today : addDays(today, -1);
  const readiness = readinessOn(days, day);
  const known = readiness.metrics.filter((m) => m.value !== null);
  const fresh = days.some((d) => d.day === today);
  return (
    <Section title="Recovery" action={<SectionLink to="/health">Details</SectionLink>}>
      <Card>
        {known.length > 0 ? (
          <>
            <p><b>{READINESS_TEXT[readiness.level]}</b>{day === today ? '' : ` (${relativeDayInText(day, today)})`}. {readiness.reason}</p>
            <StatRow>
              {known.map((m) => (
                <Stat key={m.metric} label={SHORT[m.metric]} value={HEALTH_METRICS[m.metric].format(m.value as number)} note={m.baseline ? `usually ${HEALTH_METRICS[m.metric].format(m.baseline.average)}` : undefined} />
              ))}
            </StatRow>
            {(readiness.level === 'low' || readiness.level === 'somewhatLow') && <p>How you feel decides. If you’re tired, do fewer sets or a bit less weight.</p>}
          </>
        ) : (
          <p>No data for the last two days.</p>
        )}
        {googleClientId && !fresh && (
          <Button size="s" busy={sync.busy} icon={<RefreshCw size={16} aria-hidden />} onClick={sync.run}>Get today’s data</Button>
        )}
        {sync.problem && <p role="alert">{sync.problem}</p>}
      </Card>
    </Section>
  );
}
