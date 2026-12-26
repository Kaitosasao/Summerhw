import type { RouteDefinition } from '@/app/router';
import { BodyScreen } from './BodyScreen';
import { CompareScreen } from './CompareScreen';
import { MeasurementScreen } from './MeasurementScreen';
import { PhotoScreen } from './PhotoScreen';
import { PhotosScreen } from './PhotosScreen';

export const bodyRoutes: RouteDefinition[] = [
  { pattern: '/body', screen: () => <BodyScreen /> },
  { pattern: '/body/measurements/:id', screen: ({ id = '' }) => <MeasurementScreen key={id} id={id} /> },
  { pattern: '/body/photos', screen: () => <PhotosScreen /> },
  { pattern: '/body/photos/compare', screen: () => <CompareScreen /> },
  { pattern: '/body/photos/:id', screen: ({ id = '' }) => <PhotoScreen id={id} /> },
];
