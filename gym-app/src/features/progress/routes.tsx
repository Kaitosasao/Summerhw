import type { RouteDefinition } from '@/app/router';
import { GoalsScreen } from './GoalsScreen';
import { MuscleScreen } from './MuscleScreen';
import { ProgressScreen } from './ProgressScreen';
import { RecoveryScreen } from './RecoveryScreen';
import { ReportScreen } from './ReportScreen';

export const progressRoutes: RouteDefinition[] = [
  { pattern: '/progress', screen: () => <ProgressScreen /> },
  { pattern: '/progress/goals', screen: () => <GoalsScreen /> },
  { pattern: '/progress/report', screen: () => <ReportScreen /> },
  { pattern: '/progress/recovery', screen: () => <RecoveryScreen /> },
  { pattern: '/progress/muscles/:muscle', screen: ({ muscle = '' }) => <MuscleScreen key={muscle} muscle={muscle} /> },
];
