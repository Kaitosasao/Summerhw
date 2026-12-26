import { DatabaseBackup, FileDown, HeartPulse, Info, Target } from 'lucide-react';
import type { ReactNode } from 'react';
import { applyUpdate, useUpdateReady } from '@/app/updates';
import { updateSettings } from '@/data/settings';
import { usePlans, useSettings } from '@/data/stores';
import { relativeDayInText, dayKey } from '@/domain/dates';
import { effortChoices, effortName } from '@/domain/effort';
import { BARS, EXTRA_PLATES, PLATES, withUnits } from '@/domain/settings';
import type { Settings } from '@/domain/types';
import { formatWeight, sameWeight } from '@/domain/units';
import { attempt, Button, Card, Chips, List, Notice, Row, Screen, Section, Segmented, Select, Switch, toast } from '@/ui';

const set = (change: Partial<Omit<Settings, 'id'>>) => void attempt('Couldn’t save that.', () => updateSettings(change));

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p style={{ marginBottom: 6, fontSize: 'var(--text-small)', fontWeight: 600 }}>{label}</p>
      {children}
    </div>
  );
}

export function SettingsScreen() {
  const s = useSettings();
  const plans = usePlans();
  const update = useUpdateReady();
  const plates = [...new Set([...EXTRA_PLATES[s.units], ...PLATES[s.units]])].sort((a, b) => b - a);

  return (
    <Screen title="Settings" back="/">
      {update && (
        <Notice tone="good" title="A new version is ready" action={<Button size="s" variant="primary" onClick={applyUpdate}>Update now</Button>}>
          Takes a second. Your data stays.
        </Notice>
      )}
      <List>
        <Row to="/settings/backup" icon={<DatabaseBackup size={20} />} title="Backup" detail={s.lastBackupAt ? `Last one ${relativeDayInText(dayKey(s.lastBackupAt))}` : 'Not backed up yet'} />
        <Row to="/settings/import" icon={<FileDown size={20} />} title="Import from Strong or Hevy" />
        <Row to="/health" icon={<HeartPulse size={20} />} title="Fitbit data" detail={s.lastHealthSyncAt ? `Last update ${relativeDayInText(dayKey(s.lastHealthSyncAt))}` : 'Not connected'} />
        <Row to="/progress/goals" icon={<Target size={20} />} title="Goals per muscle" />
      </List>

      <Section title="Units and look">
        <Card>
          <Labelled label="Weights">
            <Segmented label="Weights" value={s.units} onChange={(units) => void attempt('Couldn’t save that.', () => updateSettings((x) => withUnits(x, units)))} options={[{ value: 'metric', label: 'kg' }, { value: 'imperial', label: 'lb' }]} />
          </Labelled>
          <Labelled label="Effort">
            <Segmented label="Effort" value={s.effortScale} onChange={(effortScale) => set({ effortScale })} options={[{ value: 'rir', label: 'Reps left (RIR)' }, { value: 'rpe', label: 'Out of 10 (RPE)' }]} />
          </Labelled>
          <Labelled label="Colours">
            <Segmented label="Colours" value={s.theme} onChange={(theme) => set({ theme })} options={[{ value: 'system', label: 'Like phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          </Labelled>
          <Labelled label="Week starts on">
            <Segmented label="Week starts on" value={s.weekStartsOn} onChange={(weekStartsOn) => set({ weekStartsOn })} options={[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }]} />
          </Labelled>
        </Card>
      </Section>

      <Section title="Your gym" hint="Used to show which plates go on the bar.">
        <Card>
          <Select
            label="Normal barbell"
            value={String(s.barKg)}
            onChange={(v) => set({ barKg: Number(v) })}
            options={[...new Set([...BARS[s.units], s.barKg])].map((kg) => ({ value: String(kg), label: formatWeight(kg, s.units, true) }))}
          />
          <Labelled label="Plates you can use">
            <Chips
              wrap
              label="Plates you can use"
              options={plates.map((kg) => ({ value: kg, label: formatWeight(kg, s.units) }))}
              isOn={(kg) => s.platesKg.some((p) => sameWeight(p, kg))}
              onToggle={(kg) => {
                const on = s.platesKg.some((p) => sameWeight(p, kg));
                set({ platesKg: (on ? s.platesKg.filter((p) => !sameWeight(p, kg)) : [...s.platesKg, kg]).sort((a, b) => b - a) });
              }}
            />
          </Labelled>
        </Card>
      </Section>

      <Section title="During a workout">
        <Card>
          <Switch label="Start the rest timer by itself" checked={s.autoRest} onChange={(autoRest) => set({ autoRest })} />
          <Switch label="Beep when rest is over" detail="Only while the app is open and your phone isn’t on silent." checked={s.timerSound} onChange={(timerSound) => set({ timerSound })} />
          <Switch label="Keep the screen on" checked={s.keepAwake} onChange={(keepAwake) => set({ keepAwake })} />
          <Select
            label="Ask if I’m done after"
            value={String(s.idleMinutes)}
            onChange={(v) => set({ idleMinutes: Number(v) })}
            options={[...new Set([5, 10, 15, 20, 30, 60, s.idleMinutes])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: `${m} minutes without a set` }))}
          />
        </Card>
      </Section>

      <Section title="Counting sets">
        <Card>
          <Select
            label="Easiest set that still counts"
            value={String(s.volumeMinRpe)}
            onChange={(v) => set({ volumeMinRpe: Number(v) })}
            options={effortChoices(s.effortScale).filter((c) => c.rpe <= 8).map((c) => ({ value: String(c.rpe), label: `${effortName(s.effortScale)} ${c.label}: ${c.hint}` }))}
            hint="For your weekly sets per muscle. Sets you didn’t rate always count."
          />
        </Card>
      </Section>

      <Section title="Rehab">
        <Card>
          <Switch
            label="Show rehab"
            detail="A plan with your clinician’s limits, check-ins and milestones, under Body."
            checked={s.rehabEnabled}
            onChange={(on) => {
              if (!on && plans.some((p) => p.status === 'active')) {
                toast('You have an active plan. Pause or finish it first, under Body.');
                return;
              }
              set({ rehabEnabled: on });
            }}
          />
        </Card>
      </Section>
      <List>
        <Row to="/settings/about" icon={<Info size={20} />} title="About, privacy and licences" />
      </List>
    </Screen>
  );
}
