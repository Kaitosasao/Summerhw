import type { SparklineProps } from './types';
import styles from './Charts.module.css';

/** A tiny trend line without axes, for in a list. The numbers stand next to it. */
export function Sparkline({ values, label, width = 72, height = 28 }: SparklineProps) {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const range = Math.max(...values) - lo;
  const x = (i: number) => 4 + (i / (values.length - 1)) * (width - 8);
  const y = (v: number) => (range === 0 ? height / 2 : height - 5 - ((v - lo) / range) * (height - 10));
  return (
    <svg width={width} height={height} role="img" aria-label={label} style={{ color: 'var(--chart-1)' }}>
      <path className={styles.line} d={values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')} />
      <circle cx={x(values.length - 1)} cy={y(values.at(-1) as number)} r={3.5} className={styles.marker} />
    </svg>
  );
}
