import { useState } from 'react';
import { formatClock, formatNumber } from '@/domain/units';
import styles from './Charts.module.css';
import { axisRoom, ChartFrame, Key } from './frame';
import { nearestIndex, niceTicks } from './scale';

const TOP = 12;
const BOTTOM = 24;
const RIGHT = 10;
/** A longer gap means the watch lost contact: no line is drawn across it. */
const GAP_MS = 180_000;

/** Heart rate during one workout, in minutes from the start. Dashed lines are finished sets. */
export function HeartChart({ points, setTimes, minutes }: { points: readonly [number, number][]; setTimes: readonly number[]; minutes: number }) {
  const [picked, setPicked] = useState<number | null>(null);
  const height = 180;
  const ticks = niceTicks(Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1])));
  const lo = ticks[0] as number;
  const hi = ticks.at(-1) as number;
  const left = axisRoom(ticks.map(String));
  const bottom = height - BOTTOM;
  const first = Math.min(0, points[0]?.[0] ?? 0);
  const last = Math.max(minutes * 60_000, points.at(-1)?.[0] ?? 0, first + 1);
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - TOP);
  const xIn = (width: number) => (t: number) => left + ((t - first) / (last - first)) * (width - RIGHT - left);
  const clock = (ms: number) => formatClock(Math.max(0, Math.round(ms / 1000)));
  // One row a minute is plenty to read.
  const rows = points.filter((p, i) => i === 0 || Math.floor(p[0] / 60_000) !== Math.floor((points[i - 1] as [number, number])[0] / 60_000));

  return (
    <ChartFrame
      label="Heart rate during the workout"
      height={height}
      count={points.length}
      picked={picked}
      onPick={setPicked}
      indexAt={(px, width) => nearestIndex(points.map((p) => xIn(width)(p[0])), px)}
      tooltip={(i, width) => {
        const [t, bpm] = points[i] as [number, number];
        return { x: xIn(width)(t), content: <><p>{clock(t)} in</p><p><b className="num">{bpm} bpm</b></p></> };
      }}
      table={() => ({ head: ['Time in', 'Heart rate'], rows: rows.map(([t, bpm]) => [clock(t), `${bpm} bpm`]) })}
      legend={
        <>
          <Key look="line" color="var(--chart-1)">Heart rate</Key>
          {setTimes.length > 0 && <Key look="dash" color="var(--ink-3)">Set done</Key>}
        </>
      }
      draw={(width) => {
        const x = xIn(width);
        const now = picked === null ? undefined : points[picked];
        const end = Math.round(last / 60_000);
        return (
          <>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - RIGHT} y1={y(t)} y2={y(t)} className={styles.grid} />
                <text x={left - 6} y={y(t)} dy="0.35em" textAnchor="end" className={styles.tick}>{formatNumber(t)}</text>
              </g>
            ))}
            {[0, Math.round(end / 2), end].map((m, i) => (
              <text key={i} x={i === 2 ? width - RIGHT : x(m * 60_000)} y={height - 6} textAnchor={i === 0 ? 'start' : i === 1 ? 'middle' : 'end'} className={styles.tick}>{m} min</text>
            ))}
            {setTimes.map((t) => <line key={t} x1={x(t)} x2={x(t)} y1={TOP} y2={bottom} className={styles.mark} />)}
            {now && <line x1={x(now[0])} x2={x(now[0])} y1={TOP} y2={bottom} className={styles.cross} />}
            <g style={{ color: 'var(--chart-1)' }}>
              <path className={styles.line} d={points.map(([t, v], i) => `${i === 0 || t - (points[i - 1] as [number, number])[0] > GAP_MS ? 'M' : 'L'}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join('')} />
              {now && <circle cx={x(now[0])} cy={y(now[1])} r={5.5} className={styles.marker} />}
            </g>
          </>
        );
      }}
    />
  );
}
