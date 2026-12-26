import { useAudit, useCheckIns, useExercises, useFlags, useMilestones, usePlans, useReviews, useSettings } from '@/data/stores';
import { addDays } from '@/domain/dates';
import { exerciseOr } from '@/domain/exercises';
import { rehabSummary, summaryCsv, summaryHtml } from '@/domain/rehabSummary';
import { Card, EmptyState, SaveFileButton, Screen, Section, Select, useQueryState, useToday } from '@/ui';
import styles from './Rehab.module.css';

export function RehabSummaryScreen({ planId }: { planId: string }) {
  const plan = usePlans().find((p) => p.id === planId);
  const exercises = useExercises();
  const { units } = useSettings();
  const today = useToday();
  const [range, setRange] = useQueryState('days', '42');
  const lists = [useCheckIns(), useFlags(), useMilestones(), useReviews(), useAudit()] as const;
  if (!plan) return <Screen title="Summary" back="/rehab"><EmptyState title="This plan was deleted" /></Screen>;
  if (lists.some((l) => l === undefined)) return <Screen title="Summary" back="/rehab"><span /></Screen>;
  const mine = <T extends { planId: string }>(list: readonly T[] | undefined) => (list ?? []).filter((x) => x.planId === planId);
  const sections = rehabSummary(
    { plan, checkIns: mine(lists[0]), flags: mine(lists[1]), milestones: mine(lists[2]), reviews: mine(lists[3]), audit: mine(lists[4]) },
    (id) => exerciseOr(exercises, id).name,
    units,
    range === 'all' ? '2000-01-01' : addDays(today, -Number(range)),
  );
  return (
    <Screen title="Summary" back="/rehab">
      <Card>
        <p>Show this to your clinician, or send it to them. The first file opens in any browser and can be printed from there.</p>
        <Select label="Check-ins from" value={range} onChange={setRange} options={[{ value: '14', label: 'The last 2 weeks' }, { value: '42', label: 'The last 6 weeks' }, { value: '90', label: 'The last 3 months' }, { value: 'all', label: 'The whole time' }]} />
        <SaveFileButton label="Save to print or send" variant="primary" full make={() => new File([summaryHtml(sections, today)], `Rehab summary ${today}.html`, { type: 'text/html' })} />
        <SaveFileButton label="Save as spreadsheet (CSV)" full make={() => new File([summaryCsv(sections)], `Rehab summary ${today}.csv`, { type: 'text/csv' })} />
      </Card>
      {sections.map((s) => (
        <Section key={s.title} title={s.title}>
          <Card>
            {/* Wide tables scroll sideways inside the card, also with a keyboard. */}
            {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <div className={styles.table} tabIndex={0} role="region" aria-label={s.title}>
              <table>
                {s.head && <thead><tr>{s.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>}
                {/* Rows never move or change while they're on screen. */}
                {/* oxlint-disable-next-line react/no-array-index-key */}
                <tbody>{s.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={s.head?.[j] ?? j}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </Card>
        </Section>
      ))}
    </Screen>
  );
}
