import type { Equipment, Exercise, Muscle } from '@/domain/types';

/** Lower case, no accents or punctuation, so "Captain’s Chair" finds "captains chair". */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface SearchFilter {
  muscle?: Muscle | null;
  equipment?: Equipment | null;
}

/** 0 = no match. Every word typed has to start a word of the name or of one alias. */
function score(words: readonly string[], exercise: Exercise): number {
  const name = normalise(exercise.name);
  const typed = words.join(' ');
  const fits = (text: string) => {
    const parts = text.split(' ');
    return words.every((w) => parts.some((p) => p.startsWith(w)));
  };
  const aliases = exercise.aliases.map(normalise);
  if (name === typed) return 5;
  if (aliases.includes(typed)) return 4.5;
  if (name.startsWith(typed)) return 4;
  if (fits(name)) return 3;
  if (aliases.some(fits)) return 2;
  // Muscle and equipment words count too: "chest cable".
  const everything = [name, ...aliases, exercise.equipment, ...Object.keys(exercise.muscles)].join(' ').toLowerCase();
  return fits(everything) ? 1 : 0;
}

/** Best matches first, favourites ahead of equals. Without a query: by name. */
export function searchExercises(
  query: string,
  exercises: Iterable<Exercise>,
  { muscle = null, equipment = null }: SearchFilter = {},
): Exercise[] {
  const words = normalise(query).split(' ').filter(Boolean);
  return [...exercises]
    .filter((e) => !e.archived && (!equipment || e.equipment === equipment) && (!muscle || (e.muscles[muscle] ?? 0) > 0))
    .map((e) => ({ e, points: words.length === 0 ? 1 : score(words, e) }))
    .filter((r) => r.points > 0)
    .sort(
      (a, b) =>
        b.points - a.points ||
        (muscle ? (b.e.muscles[muscle] ?? 0) - (a.e.muscles[muscle] ?? 0) : 0) ||
        Number(b.e.favorite) - Number(a.e.favorite) ||
        a.e.name.localeCompare(b.e.name),
    )
    .map((r) => r.e);
}

/** The exercise with exactly this name or alias, or null. For imports. */
export function matchExerciseName(name: string, exercises: Iterable<Exercise>): Exercise | null {
  const wanted = normalise(name);
  if (!wanted) return null;
  let byAlias: Exercise | null = null;
  for (const e of exercises) {
    if (normalise(e.name) === wanted) return e;
    if (!byAlias && e.aliases.some((a) => normalise(a) === wanted)) byAlias = e;
  }
  return byAlias;
}
