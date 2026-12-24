import type { Settings, Units } from './types';
import { KG_PER_LB } from './units';

export const BARS: Record<Units, number[]> = {
  metric: [20, 15, 10, 25],
  imperial: [45, 35, 25, 55].map((lb) => lb * KG_PER_LB),
};

export const PLATES: Record<Units, number[]> = {
  metric: [25, 20, 15, 10, 5, 2.5, 1.25],
  imperial: [45, 35, 25, 10, 5, 2.5].map((lb) => lb * KG_PER_LB),
};

/** Extra sizes someone may own, offered in settings but off by default. */
export const EXTRA_PLATES: Record<Units, number[]> = {
  metric: [50, 2, 1.5, 1, 0.5],
  imperial: [100, 55, 1.25, 1, 0.5].map((lb) => lb * KG_PER_LB),
};

/** Pounds for people whose phone is set to the US, kilograms for everyone else. */
export function unitsForLocale(locale: string): Units {
  return /-(US|LR|MM)\b/i.test(locale) ? 'imperial' : 'metric';
}

export function weekStartForLocale(locale: string): 0 | 1 {
  return /-(US|CA|MX|BR|JP|KR|IN|IL|ZA|PH|TW|HK)\b/i.test(locale) ? 0 : 1;
}

export function defaultSettings(locale = 'en-GB'): Settings {
  const units = unitsForLocale(locale);
  return {
    id: 'app',
    onboardedAt: null,
    units,
    effortScale: 'rir',
    theme: 'system',
    weekStartsOn: weekStartForLocale(locale),
    barKg: BARS[units][0] as number,
    platesKg: PLATES[units],
    volumeMinRpe: 6,
    autoRest: true,
    timerSound: true,
    keepAwake: true,
    idleMinutes: 10,
    rehabEnabled: false,
    lastBackupAt: null,
    googleClientId: '',
    lastHealthSyncAt: null,
  };
}

/** Switching units also swaps the bar and plates for the usual ones there. */
export function withUnits(settings: Settings, units: Units): Settings {
  if (settings.units === units) return settings;
  return { ...settings, units, barKg: BARS[units][0] as number, platesKg: PLATES[units] };
}
