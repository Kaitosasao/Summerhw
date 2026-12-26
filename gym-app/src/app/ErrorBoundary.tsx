import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';
import { navigate } from './router';

/** Keeps one broken screen from taking the whole app down. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('A screen crashed', error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Screen title="Something broke" back="/">
        <EmptyState
          title="This screen hit a problem"
          action={
            <>
              <Button variant="primary" onClick={() => this.setState({ error: null })}>
                Try again
              </Button>
              <Button onClick={() => navigate('/settings/backup')}>Back up my data</Button>
            </>
          }
        >
          <p>Your data is safe on this phone. The rest of the app still works.</p>
          <p>
            <small>{error.message}</small>
          </p>
        </EmptyState>
      </Screen>
    );
  }
}
