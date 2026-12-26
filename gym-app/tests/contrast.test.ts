import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Reads the real token file, so a colour change that hurts legibility fails here. */
const css = readFileSync(new URL('../src/ui/tokens.css', import.meta.url), 'utf8');

function tokens(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1] as string, m[2] as string]),
  );
}
const [lightBlock = '', mediaBlock = ''] = css.split('@media (prefers-color-scheme: dark)');
const [autoDark = '', chosenDark = ''] = mediaBlock.split(":root[data-theme='dark']");
const light = tokens(lightBlock);
const dark = { ...light, ...tokens(autoDark) };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT: [string, string[]][] = [
  ['ink', ['bg', 'surface', 'well', 'well-pressed']],
  ['ink-2', ['bg', 'surface', 'well']],
  ['on-ink', ['ink']],
  ['good', ['surface', 'bg', 'good-bg']],
  ['caution', ['surface', 'bg', 'caution-bg']],
  ['stop', ['surface', 'bg', 'stop-bg']],
  ['data', ['surface', 'bg', 'data-bg']],
  ['on-fill', ['stop-fill']],
  ['ink', ['good-bg', 'caution-bg', 'stop-bg', 'data-bg']],
];
const GRAPHICS: [string, string[]][] = [
  ['ink-3', ['surface', 'bg', 'well']],
  ['good-fill', ['surface', 'bg']],
  ['stop-fill', ['surface', 'bg']],
  ['data-fill', ['surface', 'bg']],
  ['on-fill', ['good-fill']],
];

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme', (_name, t) => {
  it.each(TEXT.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg] as const)))(
    '%s text on %s is readable',
    (fg, bg) => {
      expect(contrast(t[fg] as string, t[bg] as string)).toBeGreaterThanOrEqual(4.5);
    },
  );
  it.each(GRAPHICS.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg] as const)))(
    '%s marks on %s are visible',
    (fg, bg) => {
      expect(contrast(t[fg] as string, t[bg] as string)).toBeGreaterThanOrEqual(3);
    },
  );
});

it('has the same dark colours whether dark comes from the phone or from settings', () => {
  expect(tokens(chosenDark)).toEqual(tokens(autoDark));
});
