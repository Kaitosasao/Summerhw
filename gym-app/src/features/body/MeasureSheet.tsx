import { useState } from 'react';
import { saveMeasurements } from '@/data/body';
import { useMeasurements, useSettings } from '@/data/stores';
import { dayKey } from '@/domain/dates';
import { newId } from '@/domain/ids';
import { allSeries, MEASURE_HOW, parseSeries, readingsOf, seriesId, seriesName } from '@/domain/measurements';
import type { Measurement } from '@/domain/types';
import { formatMeasurement, measurementFromDisplay, measurementUnit } from '@/domain/units';
import { attempt, Button, DateField, NumberField, Sheet, TextField, toast } from '@/ui';
import styles from './Body.module.css';

/** Several measurements at once. Only what's filled in gets saved. */
export function MeasureSheet({ onClose }: { onClose: () => void }) {
  const measurements = useMeasurements() ?? [];
  const { units } = useSettings();
  const [day, setDay] = useState(dayKey());
  const [values, setValues] = useState<Record<string, number | null>>({});
  const [ownName, setOwnName] = useState('');
  const [ownValue, setOwnValue] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const filled = Object.entries(values).filter((e): e is [string, number] => e[1] !== null);
  const own = ownName.trim();
  const count = filled.length + (own && ownValue !== null ? 1 : 0);

  const save = async () => {
    const list = own && ownValue !== null ? [...filled, [seriesId('custom', own), ownValue] as const] : filled;
    setBusy(true);
    const ok = await attempt('Couldn’t save the measurements.', async () => {
      await saveMeasurements(
        list.flatMap(([id, value]): Measurement[] => {
          const s = parseSeries(id);
          if (!s) return [];
          const same = readingsOf(measurements, id).find((r) => r.day === day && r.source === 'manual');
          return [{ id: same?.id ?? newId(), ...s, day, value: measurementFromDisplay(value, s.kind, units), note: same?.note ?? '', source: 'manual', updatedAt: Date.now() }];
        }),
      );
      return true;
    });
    setBusy(false);
    if (!ok) return;
    toast(count === 1 ? 'Measurement saved.' : `${count} measurements saved.`);
    onClose();
  };

  return (
    <Sheet
      open
      size="full"
      onClose={onClose}
      dismissible={count === 0}
      title="Measure"
      footer={<Button variant="primary" full busy={busy} disabled={count === 0} onClick={() => void save()}>{count === 0 ? 'Save' : `Save ${count}`}</Button>}
    >
      <div className={styles.form}>
        <p>Fill in what you measured, skip the rest. Pull the tape snug, not tight, and use the same spot every time.</p>
        <DateField label="Day" value={day} onChange={(d) => d && setDay(d)} max={dayKey()} />
        {allSeries(measurements)
          .filter((s) => s !== 'weight')
          .map((s) => {
            const p = parseSeries(s);
            if (!p) return null;
            const last = readingsOf(measurements, s)[0];
            const how = MEASURE_HOW[p.kind];
            return (
              <NumberField
                key={s}
                label={seriesName(s)}
                unit={measurementUnit(p.kind, units)}
                decimals={1}
                min={1}
                max={p.kind === 'bodyFat' ? 75 : 300}
                value={values[s] ?? null}
                onChange={(v) => setValues((old) => ({ ...old, [s]: v }))}
                hint={[how, last && `Last: ${formatMeasurement(last.value, p.kind, units)}.`].filter(Boolean).join(' ') || undefined}
              />
            );
          })}
        <div className={styles.pair}>
          <TextField label="Something else" placeholder="For example wrist" maxLength={30} value={ownName} onChange={setOwnName} />
          <NumberField label="Size" unit={measurementUnit('custom', units)} decimals={1} min={1} max={300} value={ownValue} onChange={setOwnValue} />
        </div>
      </div>
    </Sheet>
  );
}
