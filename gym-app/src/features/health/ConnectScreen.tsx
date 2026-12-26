import { Copy } from 'lucide-react';
import { useState } from 'react';
import { updateSettings } from '@/data/settings';
import { useSettings } from '@/data/stores';
import { attempt, Button, Card, navigate, Notice, Screen, Section, TextArea, TextField, toast } from '@/ui';
import styles from './Health.module.css';
import { acceptAnswer, beginSignIn, isClientId, redirectAddress, SCOPES } from './signIn';

function CopyLine({ label, text }: { label: string; text: string }) {
  const copy = () =>
    void attempt('Couldn’t copy. Press and hold the text instead.', async () => {
      await navigator.clipboard.writeText(text);
      toast(`${label} copied.`);
    });
  return (
    <div>
      <p className={styles.quiet}>{label}</p>
      <div className={styles.copy}>
        <code>{text}</code>
        <Button size="s" icon={<Copy size={16} aria-hidden />} aria-label={`Copy ${label.toLowerCase()}`} onClick={copy}>Copy</Button>
      </div>
    </div>
  );
}

export function ConnectScreen() {
  const settings = useSettings();
  const [id, setId] = useState(settings.googleClientId);
  const [pasted, setPasted] = useState('');
  const clean = id.trim();
  const wrong = clean !== '' && !isClientId(clean);

  const connect = async () => {
    const ok = await attempt('Couldn’t save that.', async () => (await updateSettings({ googleClientId: clean }), true));
    if (ok) beginSignIn(clean);
  };
  const usePasted = () =>
    void attempt('That address didn’t work.', async () => {
      acceptAnswer(pasted.trim());
      setPasted('');
      navigate('/health', { replace: true });
      toast('Signed in. Tap “Get new data”.');
    });

  return (
    <Screen title="Connect Fitbit data" back="/health">
      <Notice title="Why these steps?">
        Google only gives your data to a registered app. Because nobody else runs this app for you, you register your own copy. It’s free, needs no payment card and only you can use it. Google changes its pages now and then, so a button may have a slightly different name.
      </Notice>
      <Card>
        <p>First check that your Fitbit data shows up in the Google Health app on your phone, and remember which Google account that is.</p>
      </Card>
      <Section title="1. Make a project">
        <Card>
          <ol className={styles.steps}>
            <li>On a computer, open <b>console.cloud.google.com</b> and sign in with that same Google account.</li>
            <li>At the top, open the project list and choose <b>New project</b>. Any name is fine. Press <b>Create</b>, then select it.</li>
          </ol>
        </Card>
      </Section>
      <Section title="2. Turn on Google Health">
        <Card>
          <ol className={styles.steps}>
            <li>Open <b>APIs &amp; Services</b>, then <b>Library</b>.</li>
            <li>Search for <b>Google Health API</b>, open it and press <b>Enable</b>.</li>
          </ol>
        </Card>
      </Section>
      <Section title="3. Say who may use it">
        <Card>
          <ol className={styles.steps}>
            <li>Open <b>Google Auth Platform</b> and press <b>Get started</b>. Fill in a name and your email, and choose <b>External</b>.</li>
            <li>Leave it on <b>Testing</b>. Don’t publish it.</li>
            <li>Under <b>Audience</b>, at <b>Test users</b>, add your own Google address.</li>
          </ol>
        </Card>
      </Section>
      <Section title="4. Say which data">
        <Card>
          <p>Open <b>Data Access</b>, press <b>Add or remove scopes</b>, paste this in the box for adding scopes by hand, and save.</p>
          <CopyLine label="Scopes" text={SCOPES.join('\n')} />
        </Card>
      </Section>
      <Section title="5. Get your client ID">
        <Card>
          <p>Open <b>Clients</b>, press <b>Create client</b> and choose <b>Web application</b>. Paste these two, exactly as they are:</p>
          <CopyLine label="Authorised JavaScript origin" text={window.location.origin} />
          <CopyLine label="Authorised redirect URI" text={redirectAddress()} />
          <p>Press <b>Create</b> and copy the <b>Client ID</b>. You don’t need the secret. Send the ID to your phone, for example in a note to yourself.</p>
        </Card>
      </Section>
      <Section title="6. Connect">
        <Card>
          <TextField label="Client ID" value={id} onChange={setId} placeholder="…apps.googleusercontent.com" autoCapitalize="none" autoComplete="off" error={wrong ? 'A client ID ends in .apps.googleusercontent.com' : null} />
          <Button variant="primary" full disabled={!isClientId(clean)} onClick={() => void connect()}>Connect with Google</Button>
          <p className={styles.quiet}>Google will say it hasn’t checked this app. That’s right: it’s your own. Choose <b>Continue</b> and tick every box.</p>
        </Card>
      </Section>
      <Section title="Came back in Safari instead of the app?">
        <Card>
          <p>Copy the whole address from Safari and paste it here within 15 minutes.</p>
          <TextArea label="Address from Safari" value={pasted} onChange={setPasted} rows={2} />
          <Button disabled={!pasted.trim()} onClick={usePasted}>Use this address</Button>
        </Card>
      </Section>
    </Screen>
  );
}
