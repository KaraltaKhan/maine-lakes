import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  base: './', /* works from any folder, such as GitHub Pages */
  plugins: [svelte()],
  worker: { format: 'es' },
  build: {
    chunkSizeWarningLimit: 1200, /* MapLibre alone is this big */
    /* its own file, so that an app change does not make everyone download it again */
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'maplibre', test: /node_modules[\\/]maplibre-gl/ }] } } },
  },
});
