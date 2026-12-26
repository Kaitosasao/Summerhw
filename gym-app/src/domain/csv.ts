import { formatTime } from './dates';
import { exerciseOr } from './exercises';
import { isDone, workoutMinutes } from './sessions';
import type { Exercise, Id, Units, Workout } from './types';
import { kgToDisplay, weightUnit } from './units';

/** Splits CSV into rows. Copes with quotes, line breaks inside them, and any of the usual separators. */
export function parseCsv(input: string): string[][] {
  let text = input.replace(/^\uFEFF/, '');
  const marker = /^"?sep=(.)"?\r?\n/i.exec(text);
  let separator = marker?.[1];
  if (marker) text = text.slice(marker[0].length);
  if (separator === undefined) {
    const head = (text.split(/\r?\n/, 1)[0] ?? '').replace(/"[^"]*"/g, '');
    separator = [',', ';', '\t'].reduce((a, b) => (head.split(b).length > head.split(a).length ? b : a));
  }
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charAt(i);
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === separator) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

/** One line of CSV. Text that a spreadsheet would run as a formula gets a quote in front. */
export function csvLine(cells: readonly (string | number | null)[]): string {
  return cells
    .map((c) => {
      if (c === null) return '';
      if (typeof c === 'number') return String(Number(c.toFixed(3)));
      const safe = /^[=+\-@\t\r]/.test(c) ? `'${c}` : c;
      return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    })
    .join(',');
}

/** Every finished set as one row, for a spreadsheet. */
export function workoutsToCsv(workouts: readonly Workout[], exercises: ReadonlyMap<Id, Exercise>, units: Units): string {
  const unit = weightUnit(units);
  const lines = [
    csvLine(['Date', 'Started', 'Workout', 'Minutes', 'Exercise', 'Set', 'Kind', 'Side', `Weight (${unit})`, 'Reps', 'Seconds', 'Meters', 'RPE', 'Pain', 'Set note', 'Exercise note', 'Workout note']),
  ];
  for (const w of workouts) {
    for (const e of w.entries) {
      const name = exerciseOr(exercises, e.exerciseId).name;
      for (const [i, s] of e.sets.filter(isDone).entries()) {
        lines.push(
          csvLine([
            w.day, formatTime(w.startedAt), w.name, Math.round(workoutMinutes(w)), name, i + 1, s.kind, s.side,
            s.weightKg === null ? null : kgToDisplay(s.weightKg, units),
            s.reps, s.seconds, s.meters, s.rpe, s.pain, s.note, e.note, w.note,
          ]),
        );
      }
    }
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
