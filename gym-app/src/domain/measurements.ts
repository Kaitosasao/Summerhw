import { MEASUREMENT_KINDS, type Measurement, type MeasurementKind } from './types';

export const MEASUREMENT_NAMES: Record<Exclude<MeasurementKind, 'custom'>, string> = {
  weight: 'Body weight',
  bodyFat: 'Body fat',
  waist: 'Waist',
  chest: 'Chest',
  shoulders: 'Shoulders',
  hips: 'Hips',
  neck: 'Neck',
  armLeft: 'Left arm',
  armRight: 'Right arm',
  forearmLeft: 'Left forearm',
  forearmRight: 'Right forearm',
  thighLeft: 'Left thigh',
  thighRight: 'Right thigh',
  calfLeft: 'Left calf',
  calfRight: 'Right calf',
};

export const MEASURE_HOW: Partial<Record<MeasurementKind, string>> = {
  weight: 'Same time of day, for example in the morning after the toilet.',
  waist: 'At the belly button, relaxed, after breathing out.',
  chest: 'Around the widest part, arms down.',
  shoulders: 'Around the widest part, arms down.',
  hips: 'Around the widest part.',
  armLeft: 'Flexed, at the thickest part.',
  armRight: 'Flexed, at the thickest part.',
  thighLeft: 'Always the same distance above the kneecap, for example 15 cm.',
  thighRight: 'Always the same distance above the kneecap, for example 15 cm.',
  calfLeft: 'At the thickest part, standing.',
  calfRight: 'At the thickest part, standing.',
};

/** What's being measured: a kind, or the user's own name for one. Works as part of an address. */
export type SeriesId = string;

export const seriesId = (kind: MeasurementKind, customName: string | null = null): SeriesId =>
  kind === 'custom' ? `custom:${customName ?? ''}` : kind;

export function parseSeries(id: SeriesId): { kind: MeasurementKind; customName: string | null } | null {
  if (id.startsWith('custom:') && id.length > 7) return { kind: 'custom', customName: id.slice(7) };
  return id !== 'custom' && (MEASUREMENT_KINDS as readonly string[]).includes(id)
    ? { kind: id as MeasurementKind, customName: null }
    : null;
}

export function seriesName(id: SeriesId): string {
  const s = parseSeries(id);
  if (!s) return 'Measurement';
  return s.kind === 'custom' ? (s.customName as string) : MEASUREMENT_NAMES[s.kind];
}

export const seriesOf = (m: Measurement): SeriesId => seriesId(m.kind, m.customName);

/** Newest first. */
export function readingsOf(measurements: readonly Measurement[], id: SeriesId): Measurement[] {
  return measurements
    .filter((m) => seriesOf(m) === id)
    .sort((a, b) => (a.day === b.day ? b.updatedAt - a.updatedAt : a.day < b.day ? 1 : -1));
}

/** The usual ones first, then the user's own. */
export function allSeries(measurements: readonly Measurement[]): SeriesId[] {
  const usual = MEASUREMENT_KINDS.filter((k) => k !== 'custom') as string[];
  const own = [...new Set(measurements.filter((m) => m.kind === 'custom').map(seriesOf))].sort();
  return [...usual, ...own];
}
