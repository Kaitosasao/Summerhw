import { MUSCLE_NAMES, musclesIn, REGION_NAMES, REGIONS } from '@/domain/muscles';
import type { Muscle } from '@/domain/types';
import { Chips } from './choices';
import styles from './MusclePicker.module.css';

/** Choose any number of muscles, grouped by part of the body. */
export function MusclePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: readonly Muscle[];
  onChange: (muscles: Muscle[]) => void;
}) {
  return (
    <div role="group" aria-label={label} className={styles.groups}>
      {REGIONS.map((region) => (
        <div key={region}>
          <p className={styles.region}>{REGION_NAMES[region]}</p>
          <Chips
            wrap
            label={REGION_NAMES[region]}
            options={musclesIn(region).map((m) => ({ value: m, label: MUSCLE_NAMES[m] }))}
            isOn={(m) => value.includes(m)}
            onToggle={(m) => onChange(value.includes(m) ? value.filter((v) => v !== m) : [...value, m])}
          />
        </div>
      ))}
    </div>
  );
}
