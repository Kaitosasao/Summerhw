import { describe, expect, it } from 'vitest';
import { nearestIndex, niceTicks } from './scale';

describe('axis ticks', () => {
  it('covers the data with round numbers', () => {
    expect(niceTicks(0, 20)).toEqual([0, 5, 10, 15, 20]);
    expect(niceTicks(61, 78)).toEqual([60, 65, 70, 75, 80]);
    for (const [a, b] of [[0.1, 0.35], [3, 4000], [-20, 15], [82.5, 82.6]] as const) {
      const t = niceTicks(a, b);
      expect(t[0]).toBeLessThanOrEqual(a);
      expect(t.at(-1)).toBeGreaterThanOrEqual(b);
      expect(t.length).toBeGreaterThanOrEqual(3);
      expect(t.length).toBeLessThanOrEqual(7);
    }
  });
  it('copes with one value and none', () => {
    expect(niceTicks(80, 80).length).toBeGreaterThan(2);
    expect(niceTicks(0, 0)[0]).toBe(0);
    expect(niceTicks(Infinity, -Infinity)).toEqual([0, 1]);
  });
  it('finds the nearest point', () => {
    expect(nearestIndex([0, 10, 30], 21)).toBe(2);
    expect(nearestIndex([5], 100)).toBe(0);
  });
});
