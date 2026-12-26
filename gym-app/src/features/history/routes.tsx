import type { RouteDefinition } from '@/app/router';
import { HistoryScreen } from './HistoryScreen';
import { WorkoutDetail } from './WorkoutDetail';

export const historyRoutes: RouteDefinition[] = [
  { pattern: '/history', screen: () => <HistoryScreen /> },
  { pattern: '/history/:id', screen: ({ id = '' }) => <WorkoutDetail id={id} /> },
];
