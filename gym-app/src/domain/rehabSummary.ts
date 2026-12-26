import { csvLine } from './csv';
import { dayKey, formatDay } from './dates';
import { describeTarget } from './describe';
import { currentPhase, describeLimit, MILESTONES, symmetryPercent } from './rehab';
import type { AuditEntry, CheckIn, ClinicianReview, DayKey, Id, Milestone, RehabFlag, RehabPlan, RehabPrescription, Units } from './types';
import { formatNumber, formatWeight } from './units';
import { listMuscles } from './attention';

/** Everything about one plan, for the clinician: on screen, on paper or as a file. */

export interface RehabRecords {
  plan: RehabPlan;
  checkIns: readonly CheckIn[];
  flags: readonly RehabFlag[];
  milestones: readonly Milestone[];
  reviews: readonly ClinicianReview[];
  audit: readonly AuditEntry[];
}

export interface SummarySection {
  title: string;
  head?: string[];
  rows: string[][];
}

export const milestoneName = (m: Milestone): string =>
  m.kind === 'custom' ? m.customName || 'Other' : MILESTONES[m.kind].name;

export const describePrescription = (p: RehabPrescription, name: string, units: Units): string =>
  [
    `${name}: ${describeTarget(p)}`,
    p.loadKg !== null && `at most ${formatWeight(p.loadKg, units, true)}`,
    p.perWeek !== null && `${p.perWeek}× a week`,
    p.note,
  ]
    .filter(Boolean)
    .join(', ');

/** Left against right in words. Never says whether it's enough: that's for the clinician. */
export function symmetryText(m: Milestone, plan: Pick<RehabPlan, 'side'>): string {
  const how = m.kind === 'custom' ? 'percent' : MILESTONES[m.kind].compare;
  if (plan.side === null || m.left === null || m.right === null) return '';
  if (how === 'difference') {
    const d = Math.abs(m.left - m.right);
    return d === 0 ? 'Both sides the same' : `${formatNumber(d, 1)}${m.unit === '°' ? '°' : ` ${m.unit}`} difference`;
  }
  const p = symmetryPercent(m, plan.side);
  return p === null ? '' : `${plan.side === 'left' ? 'Left' : 'Right'} is ${Math.round(p)}% of the other side`;
}

const yes = (v: boolean | null) => (v === null ? '' : v ? 'Yes' : 'No');
const num = (v: number | null) => (v === null ? '' : formatNumber(v, 1));

export function rehabSummary(r: RehabRecords, exerciseName: (id: Id) => string, units: Units, since: DayKey): SummarySection[] {
  const { plan } = r;
  const phase = currentPhase(plan);
  const date = (d: DayKey | null) => (d === null ? 'not set' : formatDay(d, 'numeric'));
  const sections: SummarySection[] = [
    {
      title: plan.injury,
      rows: [
        ['Side', plan.side ?? 'not set'],
        ['Surgery', date(plan.surgeryDay)],
        ['Clinician', [plan.clinicianName, plan.clinicianContact].filter(Boolean).join(', ') || 'not set'],
        ['Covered muscles', listMuscles(plan.muscles) || 'none'],
        ['Status', plan.status],
        ['Next review', date(plan.nextReviewDay)],
      ],
    },
  ];
  if (phase) {
    sections.push({
      title: `Current phase: ${phase.name}`,
      rows: [
        ['From', date(phase.startDay)],
        ['Planned until', date(phase.endDay)],
        ['Confirmed by clinician', date(phase.approvedOn)],
        ['Stop at pain level', `${phase.painStop} of 10`],
        ['May add weight alone', phase.selfProgress ? 'Yes' : 'No'],
        ...phase.limits.map((l) => ['Limit', describeLimit(l, exerciseName, units)]),
        ...phase.prescriptions.map((p) => ['Exercise', describePrescription(p, exerciseName(p.exerciseId), units)]),
        ...(phase.note ? [['Note', phase.note]] : []),
      ],
    });
  }
  sections.push({
    title: 'Measurements',
    head: ['Date', 'What', 'Left', 'Right', 'Compared', 'By', 'Note'],
    rows: [...r.milestones].reverse().map((m) => [
      date(m.day), milestoneName(m), m.left === null ? '' : `${num(m.left)} ${m.unit}`, m.right === null ? '' : `${num(m.right)} ${m.unit}`,
      symmetryText(m, plan), m.source === 'clinician' ? 'Clinician' : 'Self', m.note,
    ]),
  });
  sections.push({
    title: `Check-ins since ${formatDay(since, 'numeric')}`,
    head: ['Date', 'Pain', 'Swelling', 'Stiffness', 'Gave way', 'Locked', 'Note'],
    rows: r.checkIns.filter((c) => c.day >= since).reverse().map((c) => [
      date(c.day), num(c.pain), c.swelling ?? '', c.stiffness ?? '', yes(c.givingWay), yes(c.locking), c.note,
    ]),
  });
  sections.push({
    title: 'Warnings',
    head: ['Date', 'What', 'Dealt with'],
    rows: r.flags.map((f) => [date(f.day), f.detail, f.handledAt === null ? 'Not yet' : `${date(dayKey(f.handledAt))}${f.handledNote ? `: ${f.handledNote}` : ''}`]),
  });
  sections.push({
    title: 'Reviews',
    head: ['Date', 'Summary', 'Changes'],
    rows: r.reviews.map((v) => [date(v.day), v.summary, v.changes]),
  });
  sections.push({
    title: 'What changed in the plan',
    head: ['Date', 'Who', 'What', 'Why'],
    rows: r.audit.map((a) => [date(dayKey(a.at)), a.actor === 'clinician' ? 'Clinician agreed' : a.actor === 'app' ? 'App' : 'User', a.summary, a.reason]),
  });
  return sections.filter((s) => s.rows.length > 0);
}

const escapeHtml = (t: string) =>
  t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** A page of its own that prints well and opens anywhere. */
export function summaryHtml(sections: readonly SummarySection[], today: DayKey): string {
  const cells = (row: readonly string[], tag: 'td' | 'th') => row.map((c) => `<${tag}>${escapeHtml(c)}</${tag}>`).join('');
  const body = sections
    .map((s) => `<h2>${escapeHtml(s.title)}</h2><table>${s.head ? `<tr>${cells(s.head, 'th')}</tr>` : ''}${s.rows.map((r) => `<tr>${cells(r, 'td')}</tr>`).join('')}</table>`)
    .join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Rehab summary</title>
<style>body{font:14px/1.4 -apple-system,sans-serif;margin:24px;color:#111}h1{font-size:22px}h2{font-size:16px;margin:22px 0 6px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:5px 7px;text-align:left;vertical-align:top}tr{break-inside:avoid}</style>
<h1>Rehab summary, ${escapeHtml(formatDay(today, 'numeric'))}</h1><p>Written down by the user of a training app. Not a medical record.</p>
${body}</html>`;
}

export const summaryCsv = (sections: readonly SummarySection[]): string =>
  `\uFEFF${sections.map((s) => [csvLine([s.title]), ...(s.head ? [csvLine(s.head)] : []), ...s.rows.map((r) => csvLine(r))].join('\r\n')).join('\r\n\r\n')}\r\n`;
