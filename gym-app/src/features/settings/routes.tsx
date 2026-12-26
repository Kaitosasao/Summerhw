import type { RouteDefinition } from '@/app/router';
import { AboutScreen } from './AboutScreen';
import { BackupScreen } from './BackupScreen';
import { ImportScreen } from './ImportScreen';
import { SettingsScreen } from './SettingsScreen';

export const settingsRoutes: RouteDefinition[] = [
  { pattern: '/settings', screen: () => <SettingsScreen /> },
  { pattern: '/settings/backup', screen: () => <BackupScreen /> },
  { pattern: '/settings/import', screen: () => <ImportScreen /> },
  { pattern: '/settings/about', screen: () => <AboutScreen /> },
];
