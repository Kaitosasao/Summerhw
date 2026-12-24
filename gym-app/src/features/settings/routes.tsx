import type { RouteDefinition } from '@/app/router';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export const settingsRoutes: RouteDefinition[] = [
  {
    pattern: '/settings',
    screen: () => (
      <Screen title="Settings" back="/">
        <EmptyState title="Being built" />
      </Screen>
    ),
  },
];
