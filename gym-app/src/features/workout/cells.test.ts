import { describe, expect, it } from 'vitest';
import { KG_PER_LB } from '@/domain/units';
import { showText, stepValue, textToValue, typeKey } from './cells';

const type = (field: Parameters<typeof typeKey>[0], keys: string) =>
  [...keys].reduce((text, k) => typeKey(field, text, k === '<' ? 'back' : k), '');

describe('number pad', () => {
  it('types weights with one decimal point and two decimals', () => {
    expect(type('weightKg', '62.5')).toBe('62.5');
    expect(type('weightKg', '62.5.5')).toBe('62.55');
    expect(type('weightKg', '.5')).toBe('0.5');
    expect(type('weightKg', '1.255')).toBe('1.25');
    expect(type('weightKg', '05')).toBe('5');
    expect(type('weightKg', '12345')).toBe('1234');
    expect(type('weightKg', '80<<')).toBe('');
  });

  it('keeps reps whole', () => {
    expect(type('reps', '1.2')).toBe('12');
    expect(type('reps', '1234')).toBe('123');
  });

  it('reads times from the right', () => {
    expect(textToValue('seconds', type('seconds', '45'), 'metric')).toBe(45);
    expect(textToValue('seconds', type('seconds', '130'), 'metric')).toBe(90);
    expect(textToValue('seconds', type('seconds', '90'), 'metric')).toBe(90);
    expect(showText('seconds', '5')).toBe('0:05');
    expect(showText('seconds', '1230')).toBe('12:30');
  });

  it('stores kilograms whatever the unit', () => {
    expect(textToValue('weightKg', '62.5', 'metric')).toBe(62.5);
    expect(textToValue('weightKg', '100', 'imperial')).toBeCloseTo(100 * KG_PER_LB);
    expect(textToValue('weightKg', '−20', 'metric')).toBe(-20);
    expect(textToValue('weightKg', '−', 'metric')).toBeNull();
    expect(textToValue('weightKg', '62.', 'metric')).toBe(62);
    expect(textToValue('meters', '2.5', 'metric')).toBe(2500);
  });

  it('steps up and down without going below zero', () => {
    expect(stepValue(60, 2.5, 1, false)).toBe(62.5);
    expect(stepValue(null, 2.5, 1, false)).toBe(2.5);
    expect(stepValue(0, 2.5, -1, false)).toBe(0);
    expect(stepValue(0, 2.5, -1, true)).toBe(-2.5);
  });
});
