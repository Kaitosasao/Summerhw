import type { RouteDefinition } from '@/app/router';
import { ProgramScreen, ProgramsScreen } from './Programs';
import { RoutineEditor } from './RoutineEditor';
import { RoutineScreen } from './RoutineScreen';
import { RoutinesScreen } from './RoutinesScreen';

export const routineRoutes: RouteDefinition[] = [
  { pattern: '/routines', screen: () => <RoutinesScreen /> },
  { pattern: '/routines/new', screen: () => <RoutineEditor id={null} />, bare: true },
  { pattern: '/routines/:id', screen: ({ id = '' }) => <RoutineScreen id={id} /> },
  { pattern: '/routines/:id/edit', screen: ({ id = '' }) => <RoutineEditor id={id} />, bare: true },
  { pattern: '/programs', screen: () => <ProgramsScreen /> },
  { pattern: '/programs/:id', screen: ({ id = '' }) => <ProgramScreen id={id} /> },
];
