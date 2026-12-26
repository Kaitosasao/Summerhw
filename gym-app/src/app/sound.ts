/**
 * The beep at the end of a rest. Made with Web Audio so it mixes with music
 * instead of pausing it. iPhones mute it in silent mode and while locked;
 * there's no way around that for a web app, so there's always a visual cue too.
 */

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

let context: AudioContext | null = null;

/** Browsers only allow sound after a tap, so call this from one. */
export function allowSound(): void {
  try {
    const session = (navigator as AudioSessionNavigator).audioSession;
    if (session) session.type = 'ambient';
    if (!context || context.state === 'closed') context = new AudioContext();
    if (context.state !== 'running') void context.resume().catch(() => undefined);
  } catch {
    context = null;
  }
}

/** Two short, clear tones. Silently does nothing when sound isn't possible. */
export function beep(): void {
  if (!context || context.state !== 'running') return;
  const start = context.currentTime + 0.02;
  for (const [delay, pitch] of [
    [0, 880],
    [0.22, 1175],
  ] as const) {
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = 'triangle';
    tone.frequency.value = pitch;
    // Fade in and out, otherwise it clicks.
    volume.gain.setValueAtTime(0, start + delay);
    volume.gain.linearRampToValueAtTime(0.5, start + delay + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.001, start + delay + 0.19);
    tone.connect(volume).connect(context.destination);
    tone.start(start + delay);
    tone.stop(start + delay + 0.2);
  }
}
