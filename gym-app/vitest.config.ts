import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    // Fixed zone with daylight saving, so date bugs show up here and not on a phone.
    env: { TZ: 'Europe/Amsterdam' },
    restoreMocks: true,
  },
});
