import { Plus, Search, Star } from 'lucide-react';
import { useMemo } from 'react';
import { useExercises } from '@/data/stores';
import { describeMuscles } from '@/domain/describe';
import { MUSCLE_NAMES } from '@/domain/muscles';
import { EQUIPMENT, MUSCLES, type Equipment, type Muscle } from '@/domain/types';
import { searchExercises } from '@/library/search';
import { Chips, EmptyState, IconLink, List, Row, Screen, Section, TextField, useQueryState } from '@/ui';
import { EQUIPMENT_NAMES } from './names';

export function ExercisesScreen() {
  const exercises = useExercises();
  const [query, setQuery] = useQueryState('q', '');
  const [muscle, setMuscle] = useQueryState('muscle', '');
  const [equipment, setEquipment] = useQueryState('equipment', '');
  const found = useMemo(
    () =>
      searchExercises(query, exercises.values(), {
        muscle: (muscle || null) as Muscle | null,
        equipment: (equipment || null) as Equipment | null,
      }),
    [query, exercises, muscle, equipment],
  );
  const plain = !query && !muscle && !equipment;
  const favorites = plain ? found.filter((e) => e.favorite) : [];
  const hidden = plain ? [...exercises.values()].filter((e) => e.archived) : [];
  const rows = (list: typeof found) => (
    <List>
      {list.map((e) => (
        <Row
          key={e.id}
          to={`/exercises/${e.id}`}
          title={e.name}
          detail={describeMuscles(e.muscles, MUSCLE_NAMES)}
          value={e.favorite && <Star size={16} fill="currentColor" aria-label="Favourite" />}
          noChevron
        />
      ))}
    </List>
  );

  return (
    <Screen
      title="Exercises"
      back="/routines"
      actions={
        <IconLink label="New exercise" to="/exercises/new">
          <Plus size={24} aria-hidden />
        </IconLink>
      }
    >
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
        onToggle={(m) => setMuscle(m === muscle ? '' : m)}
      />
      <Chips
        label="Equipment"
        options={EQUIPMENT.map((e) => ({ value: e, label: EQUIPMENT_NAMES[e] }))}
        isOn={(e) => e === equipment}
        onToggle={(e) => setEquipment(e === equipment ? '' : e)}
      />
      {favorites.length > 0 && <Section title="Favourites">{rows(favorites)}</Section>}
      {found.length > 0 ? (
        <Section title={`${found.length} ${found.length === 1 ? 'exercise' : 'exercises'}`}>{rows(found)}</Section>
      ) : (
        <EmptyState title="No exercise found">Try another word, or make your own with the plus.</EmptyState>
      )}
      {hidden.length > 0 && <Section title="Hidden">{rows(hidden)}</Section>}
    </Screen>
  );
}
