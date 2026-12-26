import { ArrowUpDown, ArrowDown, ArrowUp, ClipboardList, Dumbbell, FileInput, Plus } from 'lucide-react';
import { useState } from 'react';
import { saveCustomExercise } from '@/data/exercises';
import { blankRoutine, reorderRoutines, saveRoutine } from '@/data/routines';
import { useExercises, useRoutines, useWorkouts } from '@/data/stores';
import { relativeDayInText, weekdayName } from '@/domain/dates';
import { exerciseOr } from '@/domain/exercises';
import type { Routine } from '@/domain/types';
import { attempt, Button, EmptyState, IconButton, IconLink, LinkButton, List, navigate, PickFileButton, Row, Screen, Section, toast } from '@/ui';
import { readRoutineFile } from './share';

export function RoutinesScreen() {
  const routines = useRoutines();
  const exercises = useExercises();
  const workouts = useWorkouts();
  const [sorting, setSorting] = useState(false);

  const move = (index: number, by: 1 | -1) => {
    const ids = routines.map((r) => r.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id as string);
    void attempt('Couldn’t change the order.', () => reorderRoutines(ids));
  };

  const open = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const saved = await attempt('Couldn’t add the routine.', async () => {
      const got = readRoutineFile(await file.text(), exercises);
      for (const e of got.exercises) await saveCustomExercise(e);
      return await saveRoutine({ ...blankRoutine(got.routine.name), ...got.routine });
    });
    if (saved) {
      navigate(`/routines/${saved.id}`);
      toast('Routine added.');
    }
  };

  const detail = (r: Routine) => {
    const last = workouts?.find((w) => w.routineId === r.id);
    const names = r.items.map((i) => exerciseOr(exercises, i.exerciseId).name.replace(/ \(.*\)$/, ''));
    const when = [r.weekdays.map((d) => weekdayName(d)).join(', '), last ? `last done ${relativeDayInText(last.day)}` : '']
      .filter(Boolean)
      .join(' · ');
    return (
      <>
        {names.join(', ')}
        {when && (
          <>
            <br />
            {when}
          </>
        )}
      </>
    );
  };

  return (
    <Screen
      title="Routines"
      actions={
        <>
          {routines.length > 1 && (
            <IconButton label={sorting ? 'Done sorting' : 'Change the order'} aria-pressed={sorting} onClick={() => setSorting(!sorting)}>
              <ArrowUpDown size={21} aria-hidden />
            </IconButton>
          )}
          <IconLink label="New routine" to="/routines/new">
            <Plus size={24} aria-hidden />
          </IconLink>
        </>
      }
    >
      {routines.length === 0 ? (
        <EmptyState
          title="No routines yet"
          action={
            <LinkButton to="/routines/new" variant="primary">
              Build a routine
            </LinkButton>
          }
        >
          A routine is a list of exercises you repeat. The app fills in the weights from last time.
        </EmptyState>
      ) : (
        <List>
          {routines.map((r, i) => (
            <Row
              key={r.id}
              to={sorting ? undefined : `/routines/${r.id}`}
              title={r.name}
              detail={sorting ? undefined : detail(r)}
              trailing={
                sorting && (
                  <>
                    <IconButton label={`Move ${r.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                      <ArrowUp size={20} aria-hidden />
                    </IconButton>
                    <IconButton label={`Move ${r.name} down`} disabled={i === routines.length - 1} onClick={() => move(i, 1)}>
                      <ArrowDown size={20} aria-hidden />
                    </IconButton>
                  </>
                )
              }
            />
          ))}
        </List>
      )}
      {sorting && <Button onClick={() => setSorting(false)}>Done</Button>}
      <Section title="More">
        <List>
          <Row to="/programs" icon={<ClipboardList size={20} />} title="Ready-made programs" />
          <Row to="/exercises" icon={<Dumbbell size={20} />} title="All exercises" />
        </List>
      </Section>
      <PickFileButton label="Add a routine from a file" icon={<FileInput size={18} aria-hidden />} full onPick={(f) => void open(f)} />
    </Screen>
  );
}
