import { existsSync, readFileSync } from 'node:fs';
import { defaultClientConditions, defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const file = new URL('./public/data/release.json', import.meta.url);
const release = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).release : 'none';

export default defineConfig({
  define: { __RELEASE__: JSON.stringify(release) },
  base: './', /* works from any folder, such as GitHub Pages */
  plugins: [svelte()],
  /* component tests need Svelte's browser build; vite build never sets VITEST */
  resolve: process.env.VITEST ? { conditions: ['browser', ...defaultClientConditions] } : undefined,
  worker: { format: 'es' },
  build: {
    chunkSizeWarningLimit: 1200, /* MapLibre alone is this big */
    /* its own file, so that an app change does not make everyone download it again */
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'maplibre', test: /node_modules[\\/]maplibre-gl/ }] } } },
  },
});
