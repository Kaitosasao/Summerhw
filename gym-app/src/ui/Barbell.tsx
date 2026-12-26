import { platesFor } from '@/domain/plates';
import type { Units } from '@/domain/types';
import { formatWeight, KG_PER_LB, sameWeight } from '@/domain/units';
import styles from './Barbell.module.css';

/**
 * Plates drawn from the side, in competition colours. The same drawing shows
 * how to load a bar during a workout and how many workouts are done this week.
 */

interface PlateLook {
  fill: string;
  /** Height as a share of the biggest plate. */
  height: number;
  width: number;
}

const KG_LOOKS: [number, PlateLook][] = [
  [25, { fill: 'var(--plate-25)', height: 1, width: 13 }],
  [20, { fill: 'var(--plate-20)', height: 1, width: 11 }],
  [15, { fill: 'var(--plate-15)', height: 0.88, width: 10 }],
  [10, { fill: 'var(--plate-10)', height: 0.72, width: 9 }],
  [5, { fill: 'var(--plate-5)', height: 0.52, width: 8 }],
  [2.5, { fill: 'var(--plate-small)', height: 0.42, width: 7 }],
  [1.25, { fill: 'var(--plate-tiny)', height: 0.34, width: 6 }],
];
const LB_LOOKS: [number, PlateLook][] = [
  [55, KG_LOOKS[0]![1]],
  [45, KG_LOOKS[1]![1]],
  [35, KG_LOOKS[2]![1]],
  [25, KG_LOOKS[3]![1]],
  [10, KG_LOOKS[4]![1]],
  [5, KG_LOOKS[5]![1]],
  [2.5, KG_LOOKS[6]![1]],
];

/** The nearest standard plate at or below this weight decides the look. */
export function plateLook(plateKg: number, units: Units): PlateLook {
  const table = units === 'metric' ? KG_LOOKS : LB_LOOKS;
  const weight = units === 'metric' ? plateKg : plateKg / KG_PER_LB;
  const found = table.find(([w]) => weight >= w - 0.01);
  return (found ?? table[table.length - 1]!)[1];
}

function Plates({ plates, units, x, midY, tall }: { plates: number[]; units: Units; x: number; midY: number; tall: number }) {
  let at = x;
  return plates.map((kg, i) => {
    const look = plateLook(kg, units);
    const h = look.height * tall;
    const left = at;
    at += look.width + 2;
    return (
      <rect
        // Plates have no identity of their own; order on the bar is all there is.
        key={i}
        x={left}
        y={midY - h / 2}
        width={look.width}
        height={h}
        rx={3}
        fill={look.fill}
        className={styles.plate}
      />
    );
  });
}

/** One end of a loaded bar, with the plates in words next to it. */
export function PlateGuide({
  weightKg,
  barKg,
  platesKg,
  units,
}: {
  weightKg: number;
  barKg: number;
  platesKg: readonly number[];
  units: Units;
}) {
  const load = platesFor(weightKg, barKg, platesKg);
  const text = load.belowBar
    ? `Lighter than the bar (${formatWeight(barKg, units, true)})`
    : load.perSide.length === 0 && load.missingKg === 0
      ? `Just the bar, ${formatWeight(barKg, units, true)}`
      : `${groupPlates(load.perSide, units)} each side`;
  const width = 34 + load.perSide.reduce((s, p) => s + plateLook(p, units).width + 2, 0) + 16;
  return (
    <div className={styles.guide}>
      <svg viewBox={`0 0 ${width} 44`} height={44} width={width} aria-hidden className={styles.end}>
        <rect x={0} y={20} width={26} height={4} rx={2} fill="var(--steel-dark)" />
        <rect x={24} y={15} width={6} height={14} rx={2} fill="var(--steel)" />
        <rect x={30} y={18.5} width={width - 32} height={7} rx={2} fill="var(--steel)" />
        <Plates plates={load.perSide} units={units} x={32} midY={22} tall={42} />
      </svg>
      <div className={styles.guideText}>
        <span className="num">{text}</span>
        {load.missingKg > 0 && (
          <span className={styles.missing}>
            {formatWeight(load.missingKg, units, true)} can’t be made with your plates
          </span>
        )}
      </div>
    </div>
  );
}

/** "2 × 20 + 2.5" */
export function groupPlates(perSide: readonly number[], units: Units): string {
  const groups: { kg: number; count: number }[] = [];
  for (const kg of perSide) {
    const last = groups[groups.length - 1];
    if (last && sameWeight(last.kg, kg)) last.count += 1;
    else groups.push({ kg, count: 1 });
  }
  return groups
    .map((g) => (g.count > 1 ? `${g.count} × ${formatWeight(g.kg, units)}` : formatWeight(g.kg, units)))
    .join(' + ');
}

const WEEK_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

/**
 * This week as a barbell: one plate on each end per workout done, outlines for
 * the ones still planned.
 */
export function WeekBarbell({ done, planned }: { done: number; planned: number }) {
  const total = Math.min(WEEK_PLATES.length, Math.max(done, planned, 1));
  const looks = WEEK_PLATES.slice(0, total).map((kg) => plateLook(kg, 'metric'));
  const W = 340;
  const H = 92;
  const mid = H / 2;
  const collar = 92;
  const side = (mirror: boolean) => {
    let at = collar - 12;
    return looks.map((look, i) => {
      const w = look.width * 1.15;
      const h = look.height * 86;
      at -= w + 2.5;
      const x = mirror ? W - at - w : at;
      const isDone = i < done;
      return (
        <rect
          key={`${mirror}${i}`}
          x={x}
          y={mid - h / 2}
          width={w}
          height={h}
          rx={3.5}
          fill={isDone ? look.fill : 'none'}
          className={isDone ? styles.loaded : styles.ghost}
          style={isDone ? { animationDelay: `${120 + i * 90}ms`, ['--from' as string]: mirror ? '26px' : '-26px' } : undefined}
        />
      );
    });
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.week} aria-hidden>
      <defs>
        {/* The diamond grip cut into a bar */}
        <pattern id="knurl" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="var(--steel)" />
          <path d="M0 0H5M0 0V5" stroke="var(--steel-dark)" strokeWidth="1.3" />
        </pattern>
      </defs>
      <rect x={4} y={mid - 5} width={collar - 10} height={10} rx={3} fill="var(--steel)" />
      <rect x={W - collar + 6} y={mid - 5} width={collar - 10} height={10} rx={3} fill="var(--steel)" />
      <rect x={collar} y={mid - 3} width={W - collar * 2} height={6} fill="var(--steel)" />
      <rect x={collar + 14} y={mid - 3} width={W - collar * 2 - 28} height={6} fill="url(#knurl)" />
      <rect x={collar - 9} y={mid - 11} width={9} height={22} rx={3} fill="var(--steel-dark)" />
      <rect x={W - collar} y={mid - 11} width={9} height={22} rx={3} fill="var(--steel-dark)" />
      {side(false)}
      {side(true)}
    </svg>
  );
}
