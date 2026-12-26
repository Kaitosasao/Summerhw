import { useState } from 'react';
import { axisRoom, ChartFrame, Key } from './frame';
import { niceTicks } from './scale';
import type { BarChartProps } from './types';
import styles from './Charts.module.css';

const TOP = 12;
const BOTTOM = 24;
const RIGHT = 6;

/** A bar with rounded corners at the end of the value only. */
function barPath(x: number, w: number, top: number, bottom: number): string {
  const r = Math.min(4, w / 2, bottom - top);
  return `M${x},${bottom}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${bottom}Z`;
}

/** One amount per week or month. */
export function BarChart({ bars, label, format, axisFormat = format, band, reference, height = 190 }: BarChartProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const ticks = niceTicks(0, Math.max(0, ...bars.map((b) => b.value), band?.max ?? 0, reference?.value ?? 0) || 1);
  const hi = ticks.at(-1) as number;
  const left = axisRoom(ticks.map(axisFormat));
  const bottom = height - BOTTOM;
  const y = (v: number) => bottom - (v / hi) * (bottom - TOP);
  const slot = (width: number) => (width - RIGHT - left) / Math.max(1, bars.length);
  const middle = (i: number, width: number) => left + slot(width) * (i + 0.5);
  const unfinished = bars.some((b) => b.unfinished);

  return (
    <ChartFrame
      label={label}
      height={height}
      count={bars.length}
      picked={picked}
      onPick={setPicked}
      indexAt={(px, width) => Math.min(bars.length - 1, Math.max(0, Math.floor((px - left) / slot(width))))}
      tooltip={(i, width) => {
        const b = bars[i] as (typeof bars)[number];
        return {
          x: middle(i, width),
          content: (
            <>
              <p>{b.title ?? b.label}</p>
              <p className={styles.tipRow}>
                <b className="num">{format(b.value)}</b>
              </p>
              {b.detail && <p>{b.detail}</p>}
              {b.unfinished && <p>Still going</p>}
            </>
          ),
        };
      }}
      table={() => ({
        head: ['When', 'Amount', ...(bars.some((b) => b.detail) ? ['Details'] : [])],
        rows: [...bars]
          .reverse()
          .map((b) => [
            `${b.title ?? b.label}${b.unfinished ? ' (still going)' : ''}`,
            format(b.value),
            ...(bars.some((x) => x.detail) ? [b.detail ?? ''] : []),
          ]),
      })}
      legend={
        (band || reference || unfinished) && (
          <>
            {band && <Key look="band" color="var(--good-fill)">{band.label}</Key>}
            {reference && <Key look="dash" color="var(--ink-2)">{reference.label}</Key>}
            {unfinished && <Key look="band" color="var(--chart-1)">Still going</Key>}
          </>
        )
      }
      draw={(width) => {
        const w = Math.min(24, Math.max(2, slot(width) - 4));
        const every = Math.ceil(bars.length / Math.max(1, Math.floor((width - left) / 52)));
        return (
          <>
            {band && <rect x={left} width={Math.max(0, width - RIGHT - left)} y={y(band.max)} height={Math.max(2, y(band.min) - y(band.max))} className={styles.band} />}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - RIGHT} y1={y(t)} y2={y(t)} className={t === 0 ? styles.base : styles.grid} />
                <text x={left - 6} y={y(t)} dy="0.35em" textAnchor="end" className={styles.tick}>
                  {axisFormat(t)}
                </text>
              </g>
            ))}
            {bars.map((b, i) => (
              <g key={b.key}>
                {b.value > 0 && (
                  <path
                    d={barPath(middle(i, width) - w / 2, w, y(b.value), bottom)}
                    className={styles.bar}
                    opacity={b.unfinished ? 0.5 : picked !== null && picked !== i ? 0.6 : 1}
                  />
                )}
                {(bars.length - 1 - i) % every === 0 && (
                  <text x={middle(i, width)} y={height - 6} textAnchor="middle" className={styles.tick}>
                    {b.label}
                  </text>
                )}
              </g>
            ))}
            {reference && <line x1={left} x2={width - RIGHT} y1={y(reference.value)} y2={y(reference.value)} className={styles.reference} />}
          </>
        );
      }}
    />
  );
}
