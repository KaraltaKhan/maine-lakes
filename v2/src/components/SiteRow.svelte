<script lang="ts">
  import { app } from '../lib/app.svelte';
  import type { LatLng } from '../lib/data';
  let { ll, parts, directions = false }: { ll: LatLng; parts: (string | undefined | false)[]; directions?: boolean } = $props();
  const where = $derived(ll.map(n => n.toFixed(5)).join(', '));
  async function copy() {
    try { await navigator.clipboard.writeText(where); app.notify(`Copied ${where}`); }
    catch { app.notify(`Could not copy. The coordinates are ${where}`); }
  }
  function show() { if (app.snap === 'full') app.snap = 'half'; app.goTo([ll[1], ll[0]]); }
</script>
<div class="site"><span>{parts.filter(Boolean).join(', ')}</span>
  <div class="site__acts">
    <button class="linkbtn" onclick={show}>Show on map</button>
    {#if directions}<a class="linkbtn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination={ll.join(',')}">Directions</a>{/if}
    <button class="linkbtn" onclick={copy}>Copy GPS</button>
  </div>
</div>
