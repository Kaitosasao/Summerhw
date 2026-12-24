import type { Settings } from '@/domain/types';

const COLORS = { light: '#f1f2f2', dark: '#0e1011' } as const;

/** Use the chosen theme and remember it for the next start (see public/start.js). */
export function applyTheme(theme: Settings['theme']): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  // The strip behind the clock follows the same choice.
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const own = meta.media.includes('dark') ? 'dark' : 'light';
    meta.content = COLORS[theme === 'system' ? own : theme];
  }
  try {
    if (theme === 'system') localStorage.removeItem('theme');
    else localStorage.setItem('theme', theme);
  } catch {
    // Without storage the app simply starts in the phone's own theme.
  }
}
