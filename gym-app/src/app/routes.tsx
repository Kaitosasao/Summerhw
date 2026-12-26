import { bodyRoutes } from '@/features/body/routes';
import { exerciseRoutes } from '@/features/exercises/routes';
import { healthRoutes } from '@/features/health/routes';
import { historyRoutes } from '@/features/history/routes';
import { progressRoutes } from '@/features/progress/routes';
import { rehabRoutes } from '@/features/rehab/routes';
import { routineRoutes } from '@/features/routines/routes';
import { settingsRoutes } from '@/features/settings/routes';
import { todayRoutes } from '@/features/today/routes';
import { workoutRoutes } from '@/features/workout/routes';
import { LinkButton } from '@/ui/Button';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';
import type { RouteDefinition } from './router';

/** Every screen. Each feature lists its own in its routes.tsx. The first match wins. */
export const ROUTES: readonly RouteDefinition[] = [
  ...todayRoutes,
  ...workoutRoutes,
  ...routineRoutes,
  ...exerciseRoutes,
  ...historyRoutes,
  ...progressRoutes,
  ...bodyRoutes,
  ...rehabRoutes,
  ...healthRoutes,
  ...settingsRoutes,
];

export function NotFound() {
  return (
    <Screen title="Not found" back="/">
      <EmptyState title="There’s nothing here" action={<LinkButton to="/">Go to Today</LinkButton>}>
        It may have been deleted.
      </EmptyState>
    </Screen>
  );
}
