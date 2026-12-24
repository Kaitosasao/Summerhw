import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { installable } from './tools/installable.ts';

/**
 * Builds into /docs at the top of the repository, because GitHub Pages can
 * publish that folder without any extra set-up. All addresses are relative, so
 * the app also works in a subfolder.
 */
export default defineConfig({
  base: './',
  plugins: [react(), installable()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: {
    __BUILD_TIME__: JSON.stringify(new Date().toISOString().slice(0, 16)),
  },
  build: {
    outDir: '../docs',
    emptyOutDir: true,
    target: 'safari16.4',
    // The security policy only allows files, not data: addresses.
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
});
