import { newId } from '@/domain/ids';
import type { Id, Program, Routine, RoutineItem } from '@/domain/types';
import { db, withDatabase } from './db';

/** An empty routine, not saved yet. */
export function blankRoutine(name = '', items: RoutineItem[] = []): Routine {
  const now = Date.now();
  return {
    id: newId(),
    name,
    note: '',
    items,
    weekdays: [],
    order: 0,
    programId: null,
    createdAt: now,
    updatedAt: now,
  };
}

const nextOrder = async (): Promise<number> => ((await db.routines.orderBy('order').last())?.order ?? -1) + 1;

/** Save a routine. New ones go to the end of the list. */
export async function saveRoutine(routine: Routine): Promise<Routine> {
  return await withDatabase(() =>
    db.transaction('rw', db.routines, async () => {
      const known = await db.routines.get(routine.id);
      const saved: Routine = {
        ...routine,
        order: known?.order ?? (await nextOrder()),
        updatedAt: Date.now(),
      };
      await db.routines.put(saved);
      return saved;
    }),
  );
}

/** Delete a routine. Workouts done with it stay. Returns a function for Undo. */
export async function deleteRoutine(id: Id): Promise<(() => Promise<void>) | null> {
  const removed = await withDatabase(() =>
    db.transaction('rw', db.routines, async () => {
      const routine = await db.routines.get(id);
      if (routine) await db.routines.delete(id);
      return routine ?? null;
    }),
  );
  if (!removed) return null;
  return async () => {
    await withDatabase(() => db.routines.put(removed));
  };
}

export async function duplicateRoutine(routine: Routine): Promise<Routine> {
  return await saveRoutine({
    ...blankRoutine(`${routine.name} copy`),
    note: routine.note,
    items: routine.items.map((i) => ({ ...i, id: newId() })),
  });
}

/** Put routines in this order. */
export async function reorderRoutines(ids: readonly Id[]): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.routines, async () => {
      for (const [order, id] of ids.entries()) await db.routines.update(id, { order });
    }),
  );
}

/** Copy a starter plan into the user's own routines, ready to change. */
export async function addProgram(program: Program): Promise<Routine[]> {
  return await withDatabase(() =>
    db.transaction('rw', db.routines, async () => {
      const first = await nextOrder();
      const now = Date.now();
      const added = program.routines.map(
        (r, i): Routine => ({
          id: newId(),
          name: r.name,
          note: '',
          items: r.items.map((item) => ({ ...item, id: newId() })),
          weekdays: r.weekdays,
          order: first + i,
          programId: program.id,
          createdAt: now,
          updatedAt: now,
        }),
      );
      await db.routines.bulkPut(added);
      return added;
    }),
  );
}
