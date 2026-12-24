import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const exerciseRoutes: RouteDefinition[] = [
  {
    pattern: '/exercises',
    screen: () => (
      <Screen title="Exercises" back="/routines">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
