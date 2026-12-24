import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const routineRoutes: RouteDefinition[] = [
  {
    pattern: '/routines',
    screen: () => (
      <Screen title="Routines">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
