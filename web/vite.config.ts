import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// base './' so the same build serves from GitHub Pages, from a local static
// server, and — after the Custom UI conversion — from a Forge resource
// directory, none of which agree on a root path.
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      // The demo runs the engine the app ships, not an imitation of it.
      '@core': fileURLToPath(new URL('../src/core', import.meta.url)),
      '@repo': fileURLToPath(new URL('..', import.meta.url)),
    },
  },
  server: { port: 4321, fs: { allow: ['..'] } },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false, chunkSizeWarningLimit: 900 },
});
