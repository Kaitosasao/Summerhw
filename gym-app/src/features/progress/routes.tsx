import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const progressRoutes: RouteDefinition[] = [
  {
    pattern: '/progress',
    screen: () => (
      <Screen title="Progress">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
