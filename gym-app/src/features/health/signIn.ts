import { navigate } from '@/app/router';

/**
 * Signing in with Google without a server. The whole page goes to Google and
 * comes back with a key in the address that works for about an hour and can
 * only read. It's kept on this phone only, never logged and never backed up.
 */

const TOKEN = 'google-token';
const PENDING = 'google-sign-in';
const PENDING_MS = 15 * 60_000;
const SCOPE_BASE = 'https://www.googleapis.com/auth/googlehealth.';

export const SCOPES = ['health_metrics_and_measurements', 'sleep', 'activity_and_fitness'].map((s) => `${SCOPE_BASE}${s}.readonly`);

interface Token {
  value: string;
  expiresAt: number;
}

function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

/** The app's own address, exactly as it has to be registered with Google. */
export const redirectAddress = (): string => location.origin + location.pathname.replace(/index\.html$/, '');

export const isClientId = (text: string): boolean => /^[\w-]+\.apps\.googleusercontent\.com$/.test(text.trim());

export function currentToken(): string | null {
  const t = load<Token>(TOKEN);
  // A minute of slack, so it doesn't run out halfway.
  return t && typeof t.value === 'string' && t.expiresAt > Date.now() + 60_000 ? t.value : null;
}

export function forgetToken(): void {
  localStorage.removeItem(TOKEN);
}

/** The address of Google's sign-in page. Remembers a random code to recognise the answer by. */
export function signInAddress(clientId: string): string {
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(PENDING, JSON.stringify({ state, at: Date.now() }));
  const query = new URLSearchParams({
    client_id: clientId.trim(),
    redirect_uri: redirectAddress(),
    response_type: 'token',
    scope: SCOPES.join(' '),
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
}

export function beginSignIn(clientId: string): void {
  location.assign(signInAddress(clientId));
}

const PROBLEMS: Record<string, string> = {
  access_denied: 'Google didn’t give access. If you didn’t cancel it yourself, add your own Google address as a test user (step 3).',
  invalid_client: 'Google doesn’t know this client ID. Copy it again from step 5.',
  unauthorized_client: 'This client ID isn’t allowed to do this. In step 5 the type has to be “Web application”.',
  redirect_uri_mismatch: 'The address in Google’s settings isn’t the same as the app’s address. Copy both addresses again in step 5.',
  invalid_scope: 'Google doesn’t accept the data the app asks for. Check that the Google Health API is on (step 2).',
};

const looksLikeAnswer = (hash: string) => /[#&](access_token|error)=/.test(hash);

/** Check Google's answer and keep the key. Throws with a readable message if something's off. */
export function acceptAnswer(address: string): void {
  const hash = address.includes('#') ? address.slice(address.indexOf('#')) : '';
  if (!looksLikeAnswer(hash)) throw new Error('That address has no answer from Google in it. Copy the whole address, to the very end.');
  const answer = new URLSearchParams(hash.slice(1));
  const pending = load<{ state: string; at: number }>(PENDING);
  if (!pending || !answer.get('state') || answer.get('state') !== pending.state) throw new Error('This sign-in didn’t start here. Tap Connect and try again.');
  localStorage.removeItem(PENDING);
  if (pending.at < Date.now() - PENDING_MS) throw new Error('The sign-in took too long. Tap Connect and try again.');
  const error = answer.get('error');
  if (error) throw new Error(PROBLEMS[error] ?? `Google said: ${error.slice(0, 80)}`);
  const value = answer.get('access_token');
  const seconds = Number(answer.get('expires_in'));
  if (!value) throw new Error('Google’s answer is incomplete. Try again.');
  localStorage.setItem(TOKEN, JSON.stringify({ value, expiresAt: Date.now() + (seconds > 0 ? seconds : 3600) * 1000 } satisfies Token));
}

export type SignInResult = { ok: true } | { ok: false; message: string };
let result: SignInResult | null = null;

/** What came of the sign-in that opened the app, once. */
export function takeSignInResult(): SignInResult | null {
  const r = result;
  result = null;
  return r;
}

/**
 * Called before the app starts. If the address holds Google's answer to a
 * sign-in, take it out and keep it. Returns true if there was one.
 */
export function receiveSignIn(): boolean {
  const { hash } = location;
  if (!looksLikeAnswer(hash)) return false;
  // First of all, so the key never stays in the address or the history.
  navigate('/health', { replace: true });
  try {
    acceptAnswer(hash);
    result = { ok: true };
  } catch (error) {
    result = { ok: false, message: error instanceof Error ? error.message : 'Signing in didn’t work.' };
  }
  return true;
}
