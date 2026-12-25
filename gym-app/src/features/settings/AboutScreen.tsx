import { useState } from 'react';
import { checkForUpdate } from '@/app/updates';
import { APP_NAME } from '@/config';
import { DISCLAIMER } from '@/features/rehab/Disclaimer';
import { Button, Card, Screen, Section, toast } from '@/ui';

export function AboutScreen() {
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    await checkForUpdate(true).catch(() => undefined);
    setBusy(false);
    toast('Checked. If there’s a new version, it shows up at the top of Settings.');
  };
  return (
    <Screen title={`About ${APP_NAME}`} back="/settings">
      <Section title="Privacy">
        <Card>
          <p>Everything you log stays in this app on this phone. There’s no account, no server, no ads and no tracking.</p>
          <p>If you connect Fitbit data, this phone asks Google for it directly. Nobody else sees it.</p>
        </Card>
      </Section>
      <Section title="Not medical advice">
        <Card>
          <p>{DISCLAIMER}</p>
        </Card>
      </Section>
      <Section title="How the numbers work">
        <Card>
          <p><b>Weekly sets.</b> A set counts as one for the muscles it trains directly and half for the ones that help. Warm-ups don’t count.</p>
          <p><b>Estimated max.</b> Weight × (1 + reps ÷ 30), only for sets of up to 10 reps.</p>
          <p><b>Suggestions.</b> Based on your last sessions, your goal and how hard you rated the sets. The reason is always shown.</p>
        </Card>
      </Section>
      <Section title="Version">
        <Card>
          <p>{__BUILD_TIME__}</p>
          <Button busy={busy} onClick={() => void check()}>Check for a new version</Button>
          <a href="./licences.txt" target="_blank" rel="noreferrer">Licences of the open-source parts</a>
        </Card>
      </Section>
    </Screen>
  );
}
