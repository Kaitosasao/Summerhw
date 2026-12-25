import { Table2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import styles from './Charts.module.css';

/** What the charts have in common: size, pointer and keyboard, tooltip and table. */

export function useWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  return [ref, width];
}

/** Room for the numbers at the left, from the longest one. */
export const axisRoom = (labels: readonly string[]): number => Math.max(...labels.map((l) => l.length), 1) * 7 + 10;

export interface TableData {
  head: string[];
  rows: ReactNode[][];
}

/**
 * The drawing with everything around it. Touching or arrow keys pick a column;
 * the tooltip says what's there. Everything is also available as a table.
 */
export function ChartFrame({
  label,
  height,
  count,
  picked,
  onPick,
  indexAt,
  tooltip,
  table,
  legend,
  draw,
}: {
  label: string;
  height: number;
  /** How many positions can be picked. */
  count: number;
  picked: number | null;
  onPick: (index: number | null) => void;
  /** Which position is at x pixels, for a drawing this wide. */
  indexAt: (x: number, width: number) => number;
  tooltip: (index: number, width: number) => { x: number; content: ReactNode };
  table: () => TableData;
  legend?: ReactNode;
  draw: (width: number) => ReactNode;
}) {
  const [box, width] = useWidth();
  const [asTable, setAsTable] = useState(false);

  // A tap elsewhere puts the tooltip away.
  useEffect(() => {
    if (picked === null) return;
    const away = (e: globalThis.PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) onPick(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [picked, onPick, box]);

  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (count > 0) onPick(indexAt(e.clientX - e.currentTarget.getBoundingClientRect().left, width));
  };
  const key = (e: KeyboardEvent) => {
    if (count === 0) return;
    const at = picked ?? count - 1;
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: count - 1 }[e.key];
    if (e.key === 'Escape') onPick(null);
    else if (to !== undefined) {
      onPick(Math.min(count - 1, Math.max(0, picked === null ? at : to)));
      e.preventDefault();
    }
  };

  const tip = picked !== null && picked < count && width > 0 ? tooltip(picked, width) : null;
  const data = asTable ? table() : null;
  return (
    <figure className={styles.figure}>
      {data ? (
        <div className={styles.tableBox}>
          <table className={styles.table}>
            <caption className="sr-only">{label}</caption>
            <thead>
              <tr>
                {data.head.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{cell}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          ref={box}
          className={styles.plot}
          style={{ height }}
          role="group"
          aria-label={`${label}. Use the arrow keys to go through the points.`}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          onKeyDown={key}
          onPointerDown={point}
          onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons > 0) && point(e)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && onPick(null)}
        >
          {width > 0 && (
            <svg width={width} height={height} aria-hidden>
              {draw(width)}
            </svg>
          )}
          {tip && (
            <div
              className={styles.tooltip}
              role="status"
              style={tip.x > width / 2 ? { right: width - tip.x + 10 } : { left: tip.x + 10 }}
            >
              {tip.content}
            </div>
          )}
        </div>
      )}
      <figcaption className={styles.foot}>
        <div className={styles.legend}>{legend}</div>
        <button type="button" className={styles.toggle} aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
          <Table2 size={14} aria-hidden /> {asTable ? 'Chart' : 'Table'}
        </button>
      </figcaption>
    </figure>
  );
}

export function Key({ look, color, children }: { look: 'line' | 'dot' | 'band' | 'dash'; color: string; children: ReactNode }) {
  return (
    <span className={styles.key}>
      <i data-look={look} style={{ color }} />
      {children}
    </span>
  );
}
