import { Copy, Pencil, Play, Trash2 } from 'lucide-react';
import { deleteRoutine, duplicateRoutine } from '@/data/routines';
import { useExercises, useGoals, usePlans, useRoutines, useWorkouts } from '@/data/stores';
import { formatDay, weekdayName } from '@/domain/dates';
import { describeRest, describeTarget } from '@/domain/describe';
import { exerciseOr } from '@/domain/exercises';
import { restSecondsFor } from '@/domain/goals';
import { rulesForExercise } from '@/domain/rehab';
import type { Id } from '@/domain/types';
import { start } from '@/features/workout/start';
import { attempt, Button, confirm, EmptyState, goBack, LinkButton, List, Menu, navigate, Notice, Row, SaveFileButton, Screen, Section, toast } from '@/ui';
import { routineFile } from './share';

export function RoutineScreen({ id }: { id: Id }) {
  const routine = useRoutines().find((r) => r.id === id);
  const exercises = useExercises();
  const goals = useGoals();
  const plans = usePlans();
  const done = (useWorkouts() ?? []).filter((w) => w.routineId === id);
  if (!routine) {
    return (
      <Screen title="Routine" back="/routines">
        <EmptyState title="This routine doesn’t exist any more" />
      </Screen>
    );
  }

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${routine.name}?`, body: 'Workouts you did with it stay in your history.', action: 'Delete routine', danger: true }))) return;
    const undo = await attempt('Couldn’t delete the routine.', () => deleteRoutine(id));
    if (!undo) return;
    goBack('/routines');
    toast('Routine deleted.', { action: { label: 'Undo', run: () => void attempt('Couldn’t bring it back.', undo) } });
  };
  const copy = async () => {
    const made = await attempt('Couldn’t copy the routine.', () => duplicateRoutine(routine));
    if (made) navigate(`/routines/${made.id}/edit`);
  };
  const blocked = routine.items
    .map((i) => exerciseOr(exercises, i.exerciseId))
    .filter((e) => rulesForExercise(e, plans).blocked !== null);

  return (
    <Screen
      title={routine.name}
      back="/routines"
      actions={
        <Menu
          label="Routine options"
          title={routine.name}
          items={[
            { label: 'Edit', icon: <Pencil size={20} />, onSelect: () => navigate(`/routines/${id}/edit`) },
            { label: 'Make a copy', icon: <Copy size={20} />, onSelect: () => void copy() },
            { label: 'Delete', icon: <Trash2 size={20} />, danger: true, onSelect: () => void remove() },
          ]}
        />
      }
      footer={
        <Button variant="primary" size="l" full icon={<Play size={20} aria-hidden />} onClick={() => void start({ routineId: id })}>
          Start workout
        </Button>
      }
    >
      {routine.weekdays.length > 0 && <p>Planned on {routine.weekdays.map((d) => weekdayName(d, 'long')).join(', ')}</p>}
      {routine.note && <Notice title="Note">{routine.note}</Notice>}
      {blocked.length > 0 && (
        <Notice tone="stop" title="Your rehab plan blocks part of this">
          {blocked.map((e) => e.name).join(', ')}. Swap it or leave it out for now.
        </Notice>
      )}
      <List>
        {routine.items.map((item) => {
          const e = exerciseOr(exercises, item.exerciseId);
          const rest = restSecondsFor(e, goals, item.restSec);
          return (
            <Row
              key={item.id}
              to={`/exercises/${e.id}`}
              title={e.name}
              detail={[rest > 0 ? `Rest ${describeRest(rest)}` : '', item.note].filter(Boolean).join(' · ')}
              value={describeTarget(item)}
              noChevron
            />
          );
        })}
      </List>
      <LinkButton to={`/routines/${id}/edit`} full icon={<Pencil size={18} aria-hidden />}>
        Edit routine
      </LinkButton>
      <SaveFileButton label="Share as a file" full make={() => routineFile(routine, exercises)} />
      {done.length > 0 && (
        <Section title="Last times">
          <List>
            {done.slice(0, 5).map((w) => (
              <Row key={w.id} to={`/history/${w.id}`} title={formatDay(w.day)} />
            ))}
          </List>
        </Section>
      )}
    </Screen>
  );
}
