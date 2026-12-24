import { sameWeight } from './units';

export interface PlateLoad {
  /** Plates for one side of the bar, heaviest first, in kg. */
  perSide: number[];
  /** Weight that can't be made with the plates on hand, both sides together. */
  missingKg: number;
  /** The target is lighter than the bar itself. */
  belowBar: boolean;
}

/** Plates to put on each side of the bar, using as few as possible. */
export function platesFor(targetKg: number, barKg: number, platesKg: readonly number[]): PlateLoad {
  const eachSide = (targetKg - barKg) / 2;
  if (eachSide < -0.005) return { perSide: [], missingKg: 0, belowBar: true };
  let left = eachSide;
  const perSide: number[] = [];
  for (const plate of [...platesKg].sort((a, b) => b - a)) {
    if (plate <= 0) continue;
    while (left - plate > -0.005) {
      perSide.push(plate);
      left -= plate;
    }
  }
  const missing = sameWeight(left, 0) ? 0 : left * 2;
  return { perSide, missingKg: Math.max(0, missing), belowBar: false };
}
