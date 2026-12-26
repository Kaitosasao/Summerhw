import '@/ui/tokens.css';
import '@/ui/base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { StartError } from '@/app/StartError';
import { watchForUpdates } from '@/app/updates';
import { followTextSize, watchKeyboard } from '@/app/viewport';
import { askToKeepData, openData, watchConnection } from '@/data/boot';
import { receiveSignIn } from '@/features/health/signIn';

const root = createRoot(document.getElementById('app') as HTMLElement);

async function start(): Promise<void> {
  followTextSize();
  watchKeyboard();
  // Google sends people back with its answer in the address. Take it out before anything else.
  receiveSignIn();
  watchForUpdates();
  await openData();
  if (import.meta.env.DEV) {
    const { installDevTools } = await import('../tools/devTools.ts');
    installDevTools();
  }
  watchConnection();
  void askToKeepData();
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

start().catch((error: unknown) => {
  console.error('The app could not start', error);
  root.render(<StartError error={error} />);
});
