import { useState } from 'react';
import { snapshot } from '@/data/live';
import { settingsStore } from '@/data/stores';
import { toast } from '@/ui';
import { beginSignIn, currentToken } from './signIn';
import { SignInNeeded, syncHealth } from './sync';

/** One button for everything: signs in when needed, then gets the data. */
export function useSync() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const fetchNow = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const r = await syncHealth();
      if (r.problems.length > 0) setProblem(r.problems.join(' '));
      else toast(r.days === 0 && r.workouts === 0 ? 'Nothing new from Google.' : 'Fitbit data is up to date.');
    } catch (error) {
      if (!(error instanceof SignInNeeded)) console.error('Sync failed', error);
      setProblem(error instanceof Error ? error.message : 'That didn’t work. Try again.');
    }
    setBusy(false);
  };
  const run = () => {
    const { googleClientId } = snapshot(settingsStore);
    if (currentToken()) void fetchNow();
    else if (googleClientId) beginSignIn(googleClientId);
  };
  return { busy, problem, setProblem, run, fetchNow };
}
