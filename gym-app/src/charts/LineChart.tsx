import { useMemo, useState } from 'react';
import { addDays, dayKey, daysBetween, formatDay, monthKey } from '@/domain/dates';
import { axisRoom, ChartFrame, Key } from './frame';
import { nearestIndex, niceTicks } from './scale';
import type { LineChartProps, LineSeries } from './types';
import styles from './Charts.module.css';

const TOP = 12;
const BOTTOM = 24;
const RIGHT = 10;

const colorOf = (s: LineSeries, i: number) =>
  s.slot === 'quiet' ? 'var(--ink-3)' : `var(--chart-${s.slot ?? Math.min(3, i + 1)})`;

/** Up to five dates for the axis, evenly spread. */
function dateLabels(from: string, to: string, width: number): { day: string; text: string }[] {
  const span = daysBetween(from, to);
  const count = Math.min(Math.max(2, Math.floor(width / 85)), Math.max(1, span) + 1, 5);
  const days = [...new Set(Array.from({ length: count }, (_, i) => addDays(from, Math.round((span * i) / Math.max(1, count - 1)))))];
  const byMonth = span > 300;
  return days.map((day) => ({
    day,
    text: byMonth ? `${formatDay(day, 'short').replace(/[\d.]+/g, '').trim()} ’${monthKey(day).slice(2, 4)}` : formatDay(day, 'short'),
  }));
}

/** One to three lines over time on one scale. */
export function LineChart({
  series,
  label,
  format,
  axisFormat = format,
  band,
  reference,
  marks = [],
  from,
  to,
  fromZero = false,
  height = 200,
}: LineChartProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const days = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p.day)))].sort(), [series]);
  const first = from ?? days[0] ?? dayKey();
  const end = to ?? days.at(-1) ?? first;
  const span = Math.max(1, daysBetween(first, end));
  const single = daysBetween(first, end) === 0;

  const values = series.flatMap((s) => s.points.map((p) => p.value));
  if (band) values.push(band.min, band.max);
  if (reference) values.push(reference.value);
  if (fromZero) values.push(0);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const lo = ticks[0] as number;
  const hi = ticks.at(-1) as number;
  const left = axisRoom(ticks.map(axisFormat));
  const bottom = height - BOTTOM;
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - TOP);
  const xIn = (width: number) => (day: string) =>
    single ? (left + width - RIGHT) / 2 : left + 6 + (daysBetween(first, day) / span) * (width - RIGHT - left - 12);

  const names = series.length > 1 || band !== undefined || reference !== undefined;
  return (
    <ChartFrame
      label={label}
      height={height}
      count={days.length}
      picked={picked}
      onPick={setPicked}
      indexAt={(px, width) => nearestIndex(days.map(xIn(width)), px)}
      tooltip={(i, width) => {
        const day = days[i] as string;
        return {
          x: xIn(width)(day),
          content: (
            <>
              <p>{formatDay(day, 'numeric')}</p>
              {series.map((s, n) => {
                const p = s.points.find((q) => q.day === day);
                return (
                  p && (
                    <p key={s.name} className={styles.tipRow}>
                      {series.length > 1 && <Key look={s.look === 'dots' ? 'dot' : 'line'} color={colorOf(s, n)}>{s.name}</Key>}
                      <b className="num">{format(p.value)}</b>
                      {p.detail && <span>{p.detail}</span>}
                    </p>
                  )
                );
              })}
              {marks.filter((m) => m.day === day).map((m) => <p key={m.label}>{m.label}</p>)}
            </>
          ),
        };
      }}
      table={() => ({
        head: ['Date', ...series.map((s) => s.name), ...(series.some((s) => s.points.some((p) => p.detail)) ? ['Details'] : [])],
        rows: [...days].reverse().map((day) => {
          const here = series.map((s) => s.points.find((p) => p.day === day));
          const details = here.map((p) => p?.detail).filter(Boolean).join(', ');
          return [
            formatDay(day, 'numeric'),
            ...here.map((p) => (p ? format(p.value) : '–')),
            ...(series.some((s) => s.points.some((p) => p.detail)) ? [details] : []),
          ];
        }),
      })}
      legend={
        names && (
          <>
            {series.map((s, i) => (
              <Key key={s.name} look={s.look === 'dots' ? 'dot' : 'line'} color={colorOf(s, i)}>
                {s.name}
              </Key>
            ))}
            {band && <Key look="band" color="var(--good-fill)">{band.label}</Key>}
            {reference && <Key look="dash" color="var(--ink-2)">{reference.label}</Key>}
            {marks.length > 0 && <Key look="dash" color="var(--ink-3)">{[...new Set(marks.map((m) => m.label))].slice(0, 2).join(', ')}</Key>}
          </>
        )
      }
      draw={(width) => {
        const x = xIn(width);
        const day = picked === null ? undefined : days[picked];
        const labels = single ? [{ day: first, text: formatDay(first, 'short') }] : dateLabels(first, end, width - left);
        return (
          <>
            {band && (
              <rect x={left} width={Math.max(0, width - RIGHT - left)} y={y(band.max)} height={Math.max(2, y(band.min) - y(band.max))} className={styles.band} />
            )}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - RIGHT} y1={y(t)} y2={y(t)} className={styles.grid} />
                <text x={left - 6} y={y(t)} dy="0.35em" textAnchor="end" className={styles.tick}>
                  {axisFormat(t)}
                </text>
              </g>
            ))}
            {labels.map((l, i) => (
              <text
                key={l.day}
                x={x(l.day)}
                y={height - 6}
                textAnchor={single ? 'middle' : i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}
                className={styles.tick}
              >
                {l.text}
              </text>
            ))}
            {marks
              .filter((m) => m.day >= first && m.day <= end)
              .map((m) => (
                <line key={m.day + m.label} x1={x(m.day)} x2={x(m.day)} y1={TOP} y2={bottom} className={styles.mark} />
              ))}
            {reference && <line x1={left} x2={width - RIGHT} y1={y(reference.value)} y2={y(reference.value)} className={styles.reference} />}
            {day && <line x1={x(day)} x2={x(day)} y1={TOP} y2={bottom} className={styles.cross} />}
            {series.map((s, i) => {
              const color = colorOf(s, i);
              const crowded = s.points.length > 24;
              const last = s.points.at(-1);
              return (
                <g key={s.name} style={{ color }}>
                  {s.look !== 'dots' && (
                    <path
                      className={styles.line}
                      d={s.points.map((p, n) => `${n ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join('')}
                    />
                  )}
                  {s.points.map((p, n) =>
                    s.look === 'dots' ? (
                      <circle key={n} cx={x(p.day)} cy={y(p.value)} r={p.day === day ? 5 : 3} className={styles.dot} />
                    ) : (!crowded || p === last || p.day === day) ? (
                      <circle key={n} cx={x(p.day)} cy={y(p.value)} r={p.day === day ? 5.5 : 4} className={styles.marker} />
                    ) : null,
                  )}
                </g>
              );
            })}
          </>
        );
      }}
    />
  );
}
