import type { RouteDefinition } from '@/app/router';
import { ConnectScreen } from './ConnectScreen';
import { HealthScreen } from './HealthScreen';

export const healthRoutes: RouteDefinition[] = [
  { pattern: '/health', screen: () => <HealthScreen /> },
  { pattern: '/health/connect', screen: () => <ConnectScreen /> },
];
