import { useEffect, useMemo } from 'react';
import { useActiveWorkout, useSettings } from '@/data/stores';
import { DialogHost } from '@/ui/dialogs';
import { ToastHost } from '@/ui/toast';
import { Welcome } from '@/features/onboarding/Welcome';
import styles from './App.module.css';
import { isAppleTouch, isInstalled } from './device';
import { ErrorBoundary } from './ErrorBoundary';
import { InstallGate } from './Install';
import { RestAlarm } from './RestAlarm';
import { ResumeBar } from './ResumeBar';
import { findRoute, RouteParams, useLocation } from './router';
import { NotFound, ROUTES } from './routes';
import { TabBar } from './TabBar';
import { applyTheme } from './theme';

export function App() {
  const settings = useSettings();
  useEffect(() => applyTheme(settings.theme), [settings.theme]);

  return (
    <>
      {isAppleTouch && !isInstalled() ? (
        <InstallGate>
          <Main />
        </InstallGate>
      ) : (
        <Main />
      )}
      <DialogHost />
      <ToastHost />
    </>
  );
}

function Main() {
  const { path } = useLocation();
  const active = useActiveWorkout();
  const { onboardedAt } = useSettings();
  const found = useMemo(() => findRoute(ROUTES, path), [path]);

  if (onboardedAt === null) {
    return (
      <div className={styles.frame}>
        <Welcome />
      </div>
    );
  }

  const bare = found?.route.bare === true;
  return (
    <div className={styles.frame}>
      <ErrorBoundary key={path}>
        <RouteParams params={found?.params ?? {}}>
          {found ? found.route.screen(found.params) : <NotFound />}
        </RouteParams>
      </ErrorBoundary>
      {!bare && active && <ResumeBar workout={active} />}
      {!bare && <TabBar path={path} />}
      {active && <RestAlarm workout={active} />}
    </div>
  );
}
