import { Plus } from 'lucide-react';
import { useState } from 'react';
import { deleteReview, saveReview } from '@/data/rehab';
import { usePlans, useReviews } from '@/data/stores';
import { dayKey, formatDay } from '@/domain/dates';
import { newId } from '@/domain/ids';
import type { ClinicianReview, RehabPlan } from '@/domain/types';
import { attempt, Button, Card, DateField, EmptyState, List, Row, Screen, Section, Sheet, TextArea } from '@/ui';
import styles from './Rehab.module.css';
import { savePlan } from './save';

export function ReviewsScreen({ planId }: { planId: string }) {
  const plan = usePlans().find((p) => p.id === planId);
  const reviews = (useReviews() ?? []).filter((r) => r.planId === planId);
  const [editing, setEditing] = useState<ClinicianReview | 'new' | null>(null);
  if (!plan) return <Screen title="Reviews" back="/rehab"><EmptyState title="This plan was deleted" /></Screen>;
  return (
    <Screen title="Clinician reviews" back="/rehab" footer={<Button variant="primary" full icon={<Plus size={18} aria-hidden />} onClick={() => setEditing('new')}>Write down a review</Button>}>
      <Card>
        <DateField label="Next review" value={plan.nextReviewDay ?? ''} onChange={(d) => void savePlan(plan.id, (p) => ({ ...p, nextReviewDay: d || null }), d ? `Next review on ${formatDay(d, 'numeric')}` : 'Next review removed')} hint="Today reminds you from 7 days before." />
      </Card>
      {reviews.length === 0 ? (
        <EmptyState title="No reviews yet">After a visit, write down what your clinician said and what changes.</EmptyState>
      ) : (
        <Section title="Past reviews">
          <List>
            {reviews.map((r) => <Row key={r.id} title={r.summary || 'Review'} detail={[formatDay(r.day, 'numeric'), r.changes].filter(Boolean).join(' · ')} onClick={() => setEditing(r)} />)}
          </List>
        </Section>
      )}
      {editing && <Editor key={editing === 'new' ? 'new' : editing.id} plan={plan} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Screen>
  );
}

function Editor({ plan, item, onClose }: { plan: RehabPlan; item: ClinicianReview | null; onClose: () => void }) {
  const [d, setD] = useState<ClinicianReview>(item ?? { id: newId(), planId: plan.id, day: dayKey(), summary: '', changes: '', updatedAt: 0 });
  const run = (work: () => Promise<void>) => void attempt('Couldn’t save that.', async () => { await work(); onClose(); });
  return (
    <Sheet open size="full" onClose={onClose} title={item ? 'Change review' : 'Review'} footer={<Button variant="primary" full disabled={!d.summary.trim()} onClick={() => run(() => saveReview({ ...d, summary: d.summary.trim(), changes: d.changes.trim() }))}>Save</Button>}>
      <div className={styles.form}>
        <DateField label="Day" value={d.day} max={dayKey()} onChange={(day) => day && setD({ ...d, day })} />
        <TextArea label="What did they say?" value={d.summary} onChange={(summary) => setD({ ...d, summary })} maxLength={1000} />
        <TextArea label="What changes?" value={d.changes} onChange={(changes) => setD({ ...d, changes })} maxLength={1000} hint="This is only a note. Change the limits themselves in the phase." />
        {item && <Button variant="danger" full onClick={() => run(() => deleteReview(item.id))}>Delete</Button>}
      </div>
    </Sheet>
  );
}
