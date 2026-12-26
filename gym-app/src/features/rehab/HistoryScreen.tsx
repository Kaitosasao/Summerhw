import { useAudit, usePlans } from '@/data/stores';
import { dayKey, formatDay, formatTime } from '@/domain/dates';
import { EmptyState, List, Row, Screen, Tag } from '@/ui';

export function RehabHistoryScreen({ planId }: { planId: string }) {
  const plan = usePlans().find((p) => p.id === planId);
  const audit = (useAudit() ?? []).filter((a) => a.planId === planId);
  return (
    <Screen title="What changed and why" back="/rehab">
      {!plan || audit.length === 0 ? (
        <EmptyState title="Nothing here yet" />
      ) : (
        <List>
          {audit.map((a) => (
            <Row
              key={a.id}
              title={<>{a.summary} {a.actor === 'clinician' && <Tag>Clinician agreed</Tag>}</>}
              detail={[`${formatDay(dayKey(a.at), 'numeric')}, ${formatTime(a.at)}`, a.reason].filter(Boolean).join(' · ')}
            />
          ))}
        </List>
      )}
    </Screen>
  );
}
