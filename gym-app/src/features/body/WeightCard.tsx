import { useState } from 'react';
import { LineChart } from '@/charts';
import { saveMeasurements } from '@/data/body';
import { useMeasurements, useSettings } from '@/data/stores';
import { addDays, dayKey, relativeDay } from '@/domain/dates';
import { newId } from '@/domain/ids';
import { readingsOf } from '@/domain/measurements';
import { changePerWeek, rollingAverage } from '@/domain/trend';
import { formatMeasurement, formatNumber, measurementFromDisplay, measurementToDisplay, weightUnit } from '@/domain/units';
import { attempt, Button, Card, NumberField, Section, SectionLink, Stat, StatRow, toast, useToday } from '@/ui';
import styles from './Body.module.css';

/** Weigh-ins: one field to log today's, and the average that hides daily swings. */
export function WeightCard() {
  const all = useMeasurements() ?? [];
  const { units } = useSettings();
  const today = useToday();
  const [value, setValue] = useState<number | null>(null);
  const readings = readingsOf(all, 'weight');
  const latest = readings[0];
  const from = addDays(today, -90);
  const recent = readings.filter((r) => r.day >= addDays(from, -7));
  const smooth = rollingAverage(recent).filter((p) => p.day >= from);
  const weekly = changePerWeek(readings.filter((r) => r.day >= addDays(today, -28)));
  const show = (v: number) => formatMeasurement(v, 'weight', units);
  const unit = weightUnit(units);

  const save = async () => {
    if (value === null) return;
    const kg = measurementFromDisplay(value, 'weight', units);
    const day = dayKey();
    // One weigh-in a day: a second one corrects the first.
    const same = readings.find((r) => r.day === day && r.source === 'manual');
    const ok = await attempt('Couldn’t save your weight.', async () => {
      await saveMeasurements([{ id: same?.id ?? newId(), kind: 'weight', customName: null, day, value: kg, note: same?.note ?? '', source: 'manual', updatedAt: Date.now() }]);
      return true;
    });
    if (!ok) return;
    setValue(null);
    toast(`${show(kg)} saved.`);
  };

  return (
    <Section title="Body weight" action={latest && <SectionLink to="/body/measurements/weight">All weigh-ins</SectionLink>}>
      <Card>
        {latest && (
          <StatRow>
            <Stat label="7-day average" value={formatNumber(measurementToDisplay(rollingAverage(readings).at(-1)?.value ?? latest.value, 'weight', units), 1)} unit={unit} note={`Last: ${show(latest.value)}, ${relativeDay(latest.day, today).toLowerCase()}`} />
            <Stat
              label="Per week"
              value={weekly === null ? '–' : `${weekly > 0 ? '+' : weekly < 0 ? '−' : ''}${formatNumber(Math.abs(measurementToDisplay(weekly, 'weight', units)), 2)}`}
              unit={weekly === null ? undefined : unit}
              note={weekly === null ? 'Needs 3 weigh-ins over 2 weeks' : 'Last 4 weeks'}
            />
          </StatRow>
        )}
        {smooth.length > 1 && (
          <LineChart
            label="Body weight, last 3 months"
            height={170}
            format={show}
            axisFormat={(v) => formatNumber(measurementToDisplay(v, 'weight', units), 1)}
            series={[
              { name: 'Weigh-ins', look: 'dots', slot: 'quiet', points: recent.filter((r) => r.day >= from).map((r) => ({ day: r.day, value: r.value })).reverse() },
              { name: '7-day average', slot: 1, points: smooth },
            ]}
          />
        )}
        <div className={styles.pair}>
          <NumberField label="Weight today" unit={unit} decimals={1} min={20} max={units === 'metric' ? 400 : 880} value={value} onChange={setValue} placeholder={latest ? formatNumber(measurementToDisplay(latest.value, 'weight', units), 1) : ''} />
          <Button variant="primary" disabled={value === null} onClick={() => void save()}>Save</Button>
        </div>
      </Card>
    </Section>
  );
}
