import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const healthRoutes: RouteDefinition[] = [
  {
    pattern: '/health',
    screen: () => (
      <Screen title="Fitbit data" back="/settings">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
