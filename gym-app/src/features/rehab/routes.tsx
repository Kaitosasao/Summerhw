import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const rehabRoutes: RouteDefinition[] = [
  {
    pattern: '/rehab',
    screen: () => (
      <Screen title="Rehab" back="/body">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
