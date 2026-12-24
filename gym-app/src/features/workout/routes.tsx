import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const workoutRoutes: RouteDefinition[] = [
  {
    pattern: '/workout',
    screen: () => (
      <Screen title="Workout" back="/">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
