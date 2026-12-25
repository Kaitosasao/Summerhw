import { addProgram } from '@/data/routines';
import { useExercises, usePlans, useRoutines } from '@/data/stores';
import { weekdayName } from '@/domain/dates';
import { describeTarget } from '@/domain/describe';
import { exerciseOr } from '@/domain/exercises';
import { rulesForExercise } from '@/domain/rehab';
import type { Id } from '@/domain/types';
import { PROGRAMS } from '@/library/programs';
import { attempt, Button, confirm, EmptyState, List, navigate, Notice, Row, Screen, Section, toast } from '@/ui';

export function ProgramsScreen() {
  return (
    <Screen title="Programs" back="/routines">
      <p>Adding one copies its routines to your list. After that they’re yours to change.</p>
      <List>
        {PROGRAMS.map((p) => (
          <Row key={p.id} to={`/programs/${p.id}`} title={p.name} detail={p.summary} />
        ))}
      </List>
    </Screen>
  );
}

export function ProgramScreen({ id }: { id: Id }) {
  const program = PROGRAMS.find((p) => p.id === id);
  const routines = useRoutines();
  const exercises = useExercises();
  const plans = usePlans();
  if (!program) {
    return (
      <Screen title="Program" back="/programs">
        <EmptyState title="Program not found" />
      </Screen>
    );
  }
  const names = [
    ...new Set(
      program.routines
        .flatMap((r) => r.items)
        .map((i) => exerciseOr(exercises, i.exerciseId))
        .filter((e) => rulesForExercise(e, plans).blocked !== null)
        .map((e) => e.name),
    ),
  ];
  const add = async () => {
    if (
      routines.some((r) => r.programId === id) &&
      !(await confirm({ title: 'Add it again?', body: 'You already have routines from this program.', action: 'Add again' }))
    ) {
      return;
    }
    const added = await attempt('Couldn’t add the program.', () => addProgram(program));
    if (!added) return;
    navigate('/routines');
    toast(`${added.length} routines added.`);
  };
  return (
    <Screen
      title={program.name}
      back="/programs"
      footer={
        <Button variant="primary" size="l" full onClick={() => void add()}>
          Add to my routines
        </Button>
      }
    >
      <p>{program.summary}</p>
      {names.length > 0 && (
        <Notice tone="stop" title="Your rehab plan blocks part of this">
          {names.join(', ')}. Swap these after adding the program.
        </Notice>
      )}
      {program.routines.map((r) => (
        <Section key={r.name} title={`${r.name} · ${r.weekdays.map((d) => weekdayName(d)).join(', ')}`}>
          <List>
            {r.items.map((i, n) => (
              <Row key={n} title={exerciseOr(exercises, i.exerciseId).name} value={describeTarget(i)} />
            ))}
          </List>
        </Section>
      ))}
    </Screen>
  );
}
