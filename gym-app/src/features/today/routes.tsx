import type { RouteDefinition } from '@/app/router';
import { TodayScreen } from './TodayScreen';

export const todayRoutes: RouteDefinition[] = [{ pattern: '/', screen: () => <TodayScreen /> }];
