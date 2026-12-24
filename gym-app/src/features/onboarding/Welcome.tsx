import { updateSettings } from '@/data/settings';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';

export function Welcome() {
  return (
    <Screen title="Welcome">
      <Button variant="primary" size="l" full onClick={() => void updateSettings({ onboardedAt: Date.now() })}>
        Start
      </Button>
    </Screen>
  );
}
