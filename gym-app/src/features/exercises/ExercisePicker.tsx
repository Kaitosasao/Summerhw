import { Check, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useExercises, useWorkouts } from '@/data/stores';
import { describeMuscles } from '@/domain/describe';
import { MUSCLE_NAMES } from '@/domain/muscles';
import { MUSCLES, type Exercise, type Id, type Muscle } from '@/domain/types';
import { searchExercises } from '@/library/search';
import { Button, Chips, EmptyState, LinkButton, List, Row, Section, Sheet, TextField } from '@/ui';
import styles from './ExercisePicker.module.css';

export interface ExercisePickerProps {
  open: boolean;
  onClose: () => void;
  /** Called once with the chosen exercises, in the order they were tapped. The picker closes itself. */
  onPick: (ids: Id[]) => void;
  /** Allow several. Otherwise a tap picks right away. */
  multiple?: boolean;
  title?: string;
  /** Already in the workout or routine: marked, but still available. */
  already?: readonly Id[];
  /** Start with this muscle chosen. */
  muscle?: Muscle | null;
}

const RECENT = 12;

export function ExercisePicker(props: ExercisePickerProps) {
  return props.open ? <OpenPicker {...props} /> : null;
}

function OpenPicker({
  onClose,
  onPick,
  multiple = false,
  title = multiple ? 'Add exercises' : 'Choose an exercise',
  already = [],
  muscle: startMuscle = null,
}: ExercisePickerProps) {
  const exercises = useExercises();
  const workouts = useWorkouts();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(startMuscle);
  const [chosen, setChosen] = useState<Id[]>([]);

  const found = useMemo(() => searchExercises(query, exercises.values(), { muscle }), [query, exercises, muscle]);
  const recent = useMemo(() => {
    if (query.trim() || muscle) return [];
    const ids = [...new Set((workouts ?? []).slice(0, 12).flatMap((w) => w.exerciseIds))].slice(0, RECENT);
    return ids.map((id) => exercises.get(id)).filter((e): e is Exercise => e !== undefined && !e.archived);
  }, [workouts, exercises, query, muscle]);

  const tap = (id: Id) => {
    if (multiple) setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
    else {
      onPick([id]);
      onClose();
    }
  };
  const row = (e: Exercise) => {
    const on = chosen.includes(e.id);
    return (
      <Row
        key={e.id}
        title={e.name}
        detail={[describeMuscles(e.muscles, MUSCLE_NAMES), already.includes(e.id) ? 'already added' : '']
          .filter(Boolean)
          .join(' · ')}
        selected={multiple ? on : undefined}
        noChevron
        trailing={on ? <Check size={20} strokeWidth={3} aria-hidden /> : undefined}
        onClick={() => tap(e.id)}
      />
    );
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      size="full"
      dismissible={chosen.length === 0}
      footer={
        chosen.length > 0 ? (
          <Button
            variant="primary"
            size="l"
            full
            onClick={() => {
              onPick(chosen);
              onClose();
            }}
          >
            {chosen.length === 1 ? 'Add 1 exercise' : `Add ${chosen.length} exercises`}
          </Button>
        ) : undefined
      }
    >
      <div className={styles.filters}>
        <TextField
          label="Search exercises"
          hideLabel
          type="search"
          placeholder="Search by name or muscle"
          value={query}
          onChange={setQuery}
          icon={<Search size={18} aria-hidden />}
        />
        <Chips
          label="Muscle"
          options={MUSCLES.map((m) => ({ value: m, label: MUSCLE_NAMES[m] }))}
          isOn={(m) => m === muscle}
          onToggle={(m) => setMuscle(m === muscle ? null : m)}
        />
      </div>
      <div className={styles.results}>
        {recent.length > 0 && (
          <Section title="Recent">
            <List>{recent.map(row)}</List>
          </Section>
        )}
        {found.length > 0 ? (
          <Section title={recent.length > 0 ? 'All exercises' : undefined}>
            <List>{found.map(row)}</List>
          </Section>
        ) : (
          <EmptyState title="No exercise found">Check the spelling, or make your own.</EmptyState>
        )}
        <LinkButton to="/exercises/new" variant="quiet" full icon={<Plus size={18} aria-hidden />}>
          Make your own exercise
        </LinkButton>
      </div>
    </Sheet>
  );
}
