import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { LineChart } from '@/charts';
import { deleteMeasurement, saveMeasurements } from '@/data/body';
import { useMeasurements, useSettings } from '@/data/stores';
import { TAPE } from '@/domain/defaults';
import { addDays, dayKey, formatDay } from '@/domain/dates';
import { MEASURE_HOW, parseSeries, readingsOf, seriesName } from '@/domain/measurements';
import { rollingAverage } from '@/domain/trend';
import type { Measurement } from '@/domain/types';
import { formatMeasurement, formatNumber, measurementFromDisplay, measurementToDisplay, measurementUnit } from '@/domain/units';
import { attempt, Button, Card, DateField, EmptyState, List, NumberField, Row, Screen, Section, Select, Sheet, TextField, toast, useToday } from '@/ui';
import styles from './Body.module.css';
import { MeasureSheet } from './MeasureSheet';

export function MeasurementScreen({ id }: { id: string }) {
  const measurements = useMeasurements();
  const { units } = useSettings();
  const today = useToday();
  const [range, setRange] = useState('365');
  const [editing, setEditing] = useState<Measurement | null>(null);
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState(30);
  const series = parseSeries(id);
  if (!series) return <Screen title="Measurement" back="/body"><EmptyState title="There’s no such measurement" /></Screen>;
  if (!measurements) return <Screen title={seriesName(id)} back="/body"><span /></Screen>;
  const { kind } = series;
  const readings = readingsOf(measurements, id);
  const from = range === 'all' ? '' : addDays(today, -Number(range));
  const visible = readings.filter((r) => r.day >= from);
  const show = (v: number) => formatMeasurement(v, kind, units);
  const error = /^(arm|forearm)/.test(kind) ? TAPE.arm : /^(thigh|calf)/.test(kind) ? TAPE.leg : TAPE.torso;
  const tape = kind !== 'weight' && kind !== 'bodyFat' && kind !== 'custom';

  return (
    <Screen title={seriesName(id)} back="/body">
      {visible.length > 0 ? (
        <Card>
          <LineChart
            label={seriesName(id)}
            format={show}
            axisFormat={(v) => formatNumber(measurementToDisplay(v, kind, units), 1)}
            series={
              kind === 'weight'
                ? [
                    { name: 'Weigh-ins', look: 'dots', slot: 'quiet', points: visible.map((r) => ({ day: r.day, value: r.value })).reverse() },
                    { name: '7-day average', slot: 1, points: rollingAverage(readings).filter((p) => p.day >= from) },
                  ]
                : [{ name: seriesName(id), points: visible.map((r) => ({ day: r.day, value: r.value, detail: r.note || undefined })).reverse() }]
            }
          />
          <Select label="Period" hideLabel value={range} onChange={setRange} options={[{ value: '90', label: 'Last 3 months' }, { value: '365', label: 'Last year' }, { value: 'all', label: 'All time' }]} />
          {tape && <p>Changes under about {formatMeasurement(error.realChangeCm, kind, units)} can be just the tape. Real growth usually takes {Math.round(error.windowDays / 7)} weeks or more to show.</p>}
        </Card>
      ) : (
        <Card>{readings.length > 0 ? 'Nothing in this period.' : `${MEASURE_HOW[kind] ?? 'Nothing measured yet.'}`}{readings.length > 0 && <Button onClick={() => setRange('all')}>Show all time</Button>}</Card>
      )}
      <Button full onClick={() => setAdding(true)}>Measure now</Button>
      {readings.length > 0 && (
        <Section title="All readings">
          <List>
            {readings.slice(0, shown).map((r) => (
              <Row key={r.id} title={show(r.value)} detail={[r.source === 'google' ? 'From Google Health' : '', r.note].filter(Boolean).join(' · ') || undefined} value={formatDay(r.day, 'numeric')} onClick={() => setEditing(r)} />
            ))}
          </List>
          {readings.length > shown && <Button full onClick={() => setShown(shown + 60)}>Show more</Button>}
        </Section>
      )}
      {editing && <EditReading key={editing.id} reading={editing} onClose={() => setEditing(null)} />}
      {adding && <MeasureSheet onClose={() => setAdding(false)} />}
    </Screen>
  );
}

function EditReading({ reading, onClose }: { reading: Measurement; onClose: () => void }) {
  const { units } = useSettings();
  const { kind } = reading;
  const [value, setValue] = useState<number | null>(Number(measurementToDisplay(reading.value, kind, units).toFixed(1)));
  const [changed, setChanged] = useState(false);
  const [day, setDay] = useState(reading.day);
  const [note, setNote] = useState(reading.note);

  const save = () =>
    void attempt('Couldn’t save that.', async () => {
      if (value === null) return;
      await saveMeasurements([{ ...reading, day, note: note.trim(), value: changed ? measurementFromDisplay(value, kind, units) : reading.value, source: 'manual', updatedAt: Date.now() }]);
      onClose();
    });
  const remove = () =>
    void attempt('Couldn’t delete that.', async () => {
      const undo = await deleteMeasurement(reading.id);
      onClose();
      if (undo) toast('Reading deleted.', { action: { label: 'Undo', run: () => void undo() } });
    });

  return (
    <Sheet open onClose={onClose} title="Change reading" footer={<Button variant="primary" full disabled={value === null} onClick={save}>Save</Button>}>
      <div className={styles.form}>
        <NumberField label="Value" unit={measurementUnit(kind, units)} decimals={1} min={1} max={900} value={value} onChange={(v) => { setValue(v); setChanged(true); }} />
        <DateField label="Day" value={day} onChange={(d) => d && setDay(d)} max={dayKey()} />
        <TextField label="Note" value={note} onChange={setNote} maxLength={200} />
        <Button variant="danger" full icon={<Trash2 size={18} aria-hidden />} onClick={remove}>Delete reading</Button>
      </div>
    </Sheet>
  );
}
