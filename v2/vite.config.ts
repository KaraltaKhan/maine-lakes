import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  base: './', /* works from any folder, such as GitHub Pages */
  plugins: [svelte()],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200 },
});
