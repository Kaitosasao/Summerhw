import { useId } from 'react';
import { MUSCLE_NAMES } from '@/domain/muscles';
import type { Muscle } from '@/domain/types';
import { BODY_SHAPES } from './bodyShapes';
import type { BodyMapProps, MuscleFill } from './types';
import styles from './Charts.module.css';

const LEGEND: Record<MuscleFill, string> = {
  under: 'Under target',
  in: 'On target',
  over: 'Over target',
  none: 'No target',
  direct: 'Trained directly',
  helper: 'Helps out',
  picked: 'Picked',
};
const ORDER = Object.keys(LEGEND) as MuscleFill[];
const VIEWS = { front: '30 90 664 1290', back: '754 90 664 1290' } as const;

/** Front and back of a body with muscles filled in. */
export function BodyMap({ fills, label, onSelect, view = 'both' }: BodyMapProps) {
  const id = useId();
  const used = ORDER.filter((f) => Object.values(fills).includes(f));

  const shape = (muscle: Muscle, d: string, clip?: string) => (
    // The same choices exist as text next to the map, so this is only a shortcut.
    <path
      key={`${muscle}${clip ?? ''}`}
      d={d}
      clipPath={clip ? `url(#${id}${clip})` : undefined}
      className={styles.muscle}
      data-fill={fills[muscle]}
      onClick={onSelect ? () => onSelect(muscle) : undefined}
    >
      <title>{MUSCLE_NAMES[muscle]}</title>
    </path>
  );
  const views = (['front', 'back'] as const).filter((v) => view === 'both' || view === v);
  return (
    <div className={styles.body}>
      <div className={styles.figures} role="img" aria-label={label} data-tappable={onSelect ? true : undefined}>
        {views.map((v) => {
          const { plain, muscles } = BODY_SHAPES[v];
          return (
            <svg key={v} viewBox={VIEWS[v]} aria-hidden>
              <defs>
                <clipPath id={`${id}near`} clipPathUnits="objectBoundingBox">
                  <rect width="0.5" height="1" />
                </clipPath>
                <clipPath id={`${id}far`} clipPathUnits="objectBoundingBox">
                  <rect x="0.5" width="0.5" height="1" />
                </clipPath>
              </defs>
              <path d={plain} className={styles.plain} />
              {Object.entries(muscles).map(([m, d]) =>
                m === 'deltsLeft'
                  ? [shape('sideDelts', d, 'near'), shape('frontDelts', d, 'far')]
                  : m === 'deltsRight'
                    ? [shape('frontDelts', d, 'near'), shape('sideDelts', d, 'far')]
                    : shape(m as Muscle, d),
              )}
            </svg>
          );
        })}
      </div>
      {used.length > 0 && !(used.length === 1 && used[0] === 'picked') && (
        <p className={styles.bodyLegend}>
          {used.map((f) => (
            <span key={f} className={styles.key}>
              <i data-look="swatch" data-fill={f} />
              {LEGEND[f]}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
