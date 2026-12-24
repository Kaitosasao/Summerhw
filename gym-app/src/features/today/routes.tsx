import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const todayRoutes: RouteDefinition[] = [
  {
    pattern: '/',
    screen: () => (
      <Screen title="Today">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
