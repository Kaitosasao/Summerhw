import type { RouteDefinition } from '@/app/router';
import { ExerciseEditor } from './ExerciseEditor';
import { ExerciseScreen } from './ExerciseScreen';
import { ExercisesScreen } from './ExercisesScreen';

export const exerciseRoutes: RouteDefinition[] = [
  { pattern: '/exercises', screen: () => <ExercisesScreen /> },
  { pattern: '/exercises/new', screen: () => <ExerciseEditor id={null} />, bare: true },
  { pattern: '/exercises/:id', screen: ({ id = '' }) => <ExerciseScreen id={id} /> },
  { pattern: '/exercises/:id/edit', screen: ({ id = '' }) => <ExerciseEditor id={id} />, bare: true },
];
