import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const historyRoutes: RouteDefinition[] = [
  {
    pattern: '/history',
    screen: () => (
      <Screen title="History">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
