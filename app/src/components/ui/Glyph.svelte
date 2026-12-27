<script lang="ts">
  /* the water's own outline, small; a plain dot when the state has no shape for it */
  import { app } from '../../lib/app.svelte';
  let { id, color, line = false }: { id: string; color: string; line?: boolean } = $props();
  const g = $derived(app.glyphs[id]);
</script>
<svg class="shape" viewBox={g ? `-3 -3 ${g[0] + 6} ${g[1] + 6}` : '0 0 60 60'} aria-hidden="true">
  {#if g}<path d={g[2]} fill={line ? 'none' : color} fill-rule="evenodd" stroke={color} stroke-width={line ? 3.5 : 1} stroke-linejoin="round" stroke-linecap="round" />
  {:else}<circle cx="30" cy="30" r="6" fill={color} />{/if}
</svg>
