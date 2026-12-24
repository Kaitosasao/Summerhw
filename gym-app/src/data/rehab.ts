import { addDays } from '@/domain/dates';
import { RISING_PAIN_DAYS } from '@/domain/defaults';
import { newId } from '@/domain/ids';
import { redFlags } from '@/domain/rehab';
import type {
  AuditEntry,
  CheckIn,
  ClinicianReview,
  DayKey,
  Id,
  Milestone,
  RehabFlag,
  RehabPlan,
} from '@/domain/types';
import { db, withDatabase } from './db';

/**
 * Rehab records. Every change to a plan is written together with a line in its
 * history, in one transaction, so the two can never disagree.
 */

export interface AuditNote {
  /** Who decided it. */
  actor: AuditEntry['actor'];
  /** One sentence: what changed, from what to what. */
  summary: string;
  reason?: string;
}

const auditEntry = (planId: Id, note: AuditNote): AuditEntry => ({
  id: newId(),
  planId,
  at: Date.now(),
  actor: note.actor,
  summary: note.summary,
  reason: note.reason ?? '',
});

export async function createPlan(plan: RehabPlan, note: AuditNote): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.rehabPlans, db.audit, async () => {
      await db.rehabPlans.put(plan);
      await db.audit.put(auditEntry(plan.id, note));
    }),
  );
}

/** Change a plan and record why. Returns the saved plan, or null if it's gone. */
export async function changePlan(
  planId: Id,
  change: (plan: RehabPlan) => RehabPlan,
  note: AuditNote | readonly AuditNote[],
): Promise<RehabPlan | null> {
  return await withDatabase(() =>
    db.transaction('rw', db.rehabPlans, db.audit, async () => {
      const before = await db.rehabPlans.get(planId);
      if (!before) return null;
      const after: RehabPlan = { ...change(before), id: planId, updatedAt: Date.now() };
      await db.rehabPlans.put(after);
      const notes: readonly AuditNote[] = 'summary' in note ? [note] : note;
      await db.audit.bulkPut(notes.map((n) => auditEntry(planId, n)));
      return after;
    }),
  );
}

/** Write something in a plan's history without changing the plan, e.g. a limit that was overruled. */
export async function addAuditNote(planId: Id, note: AuditNote): Promise<void> {
  await withDatabase(() => db.audit.put(auditEntry(planId, note)));
}

/** Delete a plan with everything that belongs to it. */
export async function deletePlan(planId: Id): Promise<void> {
  const tables = [db.checkIns, db.rehabFlags, db.milestones, db.reviews, db.audit] as const;
  await withDatabase(() =>
    db.transaction('rw', [db.rehabPlans, ...tables], async () => {
      await db.rehabPlans.delete(planId);
      for (const table of tables) await table.where('planId').equals(planId).delete();
    }),
  );
}

/** One check-in per plan per day, so saving again corrects the earlier one. */
export const checkInId = (planId: Id, day: DayKey): Id => `${planId}:${day}`;

/**
 * Save a check-in and raise red flags for warning signs. A flag stays until
 * the user says they acted on it. Correcting a check-in takes back flags that
 * no longer apply, unless they were already handled. Pain is compared over
 * several days, so the check-ins right after this one are looked at again too.
 * Returns the flags that are new.
 */
export async function saveCheckIn(checkIn: CheckIn): Promise<RehabFlag[]> {
  const record: CheckIn = {
    ...checkIn,
    id: checkInId(checkIn.planId, checkIn.day),
    updatedAt: Date.now(),
  };
  return await withDatabase(() =>
    db.transaction('rw', db.checkIns, db.rehabFlags, async () => {
      await db.checkIns.put(record);
      return await refreshFlags(record.planId, record.day);
    }),
  );
}

export async function deleteCheckIn(checkIn: CheckIn): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.checkIns, db.rehabFlags, async () => {
      await db.checkIns.delete(checkIn.id);
      await refreshFlags(checkIn.planId, checkIn.day);
    }),
  );
}

/** Work out the flags again for one day and the days it affects. Runs inside a transaction. */
async function refreshFlags(planId: Id, from: DayKey): Promise<RehabFlag[]> {
  const to = addDays(from, RISING_PAIN_DAYS - 1);
  const checkIns = await db.checkIns.where('planId').equals(planId).toArray();
  const known = (await db.rehabFlags.where('planId').equals(planId).toArray()).filter(
    (f) => f.day >= from && f.day <= to,
  );
  const wanted = checkIns
    .filter((c) => c.day >= from && c.day <= to)
    .flatMap((c) =>
      redFlags(c, checkIns).map(
        (flag): RehabFlag => ({
          id: `${c.id}:${flag.kind}`,
          planId,
          kind: flag.kind,
          day: c.day,
          detail: flag.detail,
          raisedAt: Date.now(),
          handledAt: null,
          handledNote: '',
        }),
      ),
    );
  const outdated = known.filter((f) => f.handledAt === null && !wanted.some((w) => w.id === f.id));
  const fresh = wanted.filter((w) => !known.some((f) => f.id === w.id));
  await db.rehabFlags.bulkDelete(outdated.map((f) => f.id));
  await db.rehabFlags.bulkPut(fresh);
  return fresh;
}

/** The user says they contacted their care team about a red flag. */
export async function handleFlag(flag: RehabFlag, note: string): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.rehabFlags, db.audit, async () => {
      await db.rehabFlags.put({ ...flag, handledAt: Date.now(), handledNote: note });
      await db.audit.put(
        auditEntry(flag.planId, { actor: 'user', summary: `Acted on a warning: ${flag.detail}`, reason: note }),
      );
    }),
  );
}

export async function saveMilestone(milestone: Milestone): Promise<void> {
  await withDatabase(() => db.milestones.put({ ...milestone, updatedAt: Date.now() }));
}

export async function deleteMilestone(id: Id): Promise<void> {
  await withDatabase(() => db.milestones.delete(id));
}

export async function saveReview(review: ClinicianReview): Promise<void> {
  await withDatabase(() => db.reviews.put({ ...review, updatedAt: Date.now() }));
}

export async function deleteReview(id: Id): Promise<void> {
  await withDatabase(() => db.reviews.delete(id));
}
