import type { RouteDefinition } from '@/app/router';
import { CheckInScreen } from './CheckInScreen';
import { RehabHistoryScreen } from './HistoryScreen';
import { MilestonesScreen } from './MilestonesScreen';
import { PhaseScreen } from './PhaseScreen';
import { EditPlanScreen, NewPlanScreen } from './PlanEditScreen';
import { RehabScreen } from './RehabScreen';
import { ReviewsScreen } from './ReviewsScreen';
import { RehabSummaryScreen } from './SummaryScreen';

export const rehabRoutes: RouteDefinition[] = [
  { pattern: '/rehab', screen: () => <RehabScreen /> },
  { pattern: '/rehab/new', screen: () => <NewPlanScreen /> },
  { pattern: '/rehab/check-in', screen: () => <CheckInScreen /> },
  { pattern: '/rehab/plans/:id', screen: ({ id = '' }) => <EditPlanScreen key={id} id={id} /> },
  { pattern: '/rehab/phases/:id', screen: ({ id = '' }) => <PhaseScreen key={id} id={id} /> },
  { pattern: '/rehab/milestones/:id', screen: ({ id = '' }) => <MilestonesScreen planId={id} /> },
  { pattern: '/rehab/reviews/:id', screen: ({ id = '' }) => <ReviewsScreen planId={id} /> },
  { pattern: '/rehab/history/:id', screen: ({ id = '' }) => <RehabHistoryScreen planId={id} /> },
  { pattern: '/rehab/summary/:id', screen: ({ id = '' }) => <RehabSummaryScreen planId={id} /> },
];
