import type { RouteDefinition } from '@/app/router';
import { EditScreen } from './EditScreen';
import { SummaryScreen } from './SummaryScreen';
import { WorkoutScreen } from './WorkoutScreen';

export const workoutRoutes: RouteDefinition[] = [
  { pattern: '/workout', screen: () => <WorkoutScreen />, bare: true },
  { pattern: '/workout/summary/:id', screen: ({ id = '' }) => <SummaryScreen id={id} />, bare: true },
  { pattern: '/history/:id/edit', screen: ({ id = '' }) => <EditScreen id={id} />, bare: true },
];
