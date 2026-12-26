import { handleFlag } from '@/data/rehab';
import { useFlags, usePlans } from '@/data/stores';
import { formatDay } from '@/domain/dates';
import { FLAG_NAMES } from '@/domain/rehab';
import type { RehabFlag } from '@/domain/types';
import { askReason, attempt, Button, Notice } from '@/ui';

/** Warning signs that nobody acted on yet. They stay until the user says they did. */
export function OpenFlags() {
  const plans = usePlans();
  const flags = (useFlags() ?? []).filter((f) => f.handledAt === null && plans.some((p) => p.id === f.planId));
  const handle = async (flag: RehabFlag) => {
    const note = await askReason({
      title: 'What did your care team say?',
      body: 'This goes in your rehab history. If you haven’t reached them yet, leave the warning here.',
      label: 'Their advice',
      placeholder: 'For example: rest today, visit on Thursday',
      action: 'I contacted them',
    });
    if (note !== null) await attempt('Couldn’t save that.', () => handleFlag(flag, note));
  };
  return flags.map((f) => {
    const contact = plans.find((p) => p.id === f.planId)?.clinicianContact;
    return (
      <Notice key={f.id} tone="stop" title={FLAG_NAMES[f.kind]} action={<Button size="s" onClick={() => void handle(f)}>I contacted my care team</Button>}>
        {f.detail} ({formatDay(f.day, 'medium')}) Stop training this area and contact your care team{contact ? `: ${contact}` : ''}.
      </Notice>
    );
  });
}
