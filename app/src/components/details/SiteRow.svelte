<script lang="ts">
  import { app } from '../../lib/app.svelte';
  import type { LatLng } from '../../lib/data';
  import Ext from '../ui/Ext.svelte';
  import Icon from '../ui/Icon.svelte';
  let { ll, title, kind = '', info = '', directions = false, point = 'site' }: { ll: LatLng; title: string; kind?: string; info?: string; directions?: boolean; point?: 'site' | 'dam' | 'section' } = $props();
  const where = $derived(ll.map(n => n.toFixed(5)).join(', '));
  /* tells apart the same buttons on different places for screen readers */
  const which = $derived(`, ${[title, kind, 'at ' + where].filter(Boolean).join(', ')}`);
  async function copy() {
    try { await navigator.clipboard.writeText(where); app.notify('Coordinates copied'); }
    catch { app.notify(`Could not copy. The coordinates are ${where}`); }
  }
  function show() { app.showPoint({ ll: [ll[1], ll[0]], title, kind: point, owner: app.selected?.id ?? '' }); }
</script>
<article class="landing" aria-label={title}><div class="inline"><b>{title}</b><small>{kind}</small></div>
  {#if info}<p class="sub">{info}</p>{/if}
  <div class="actions"><button class="textbtn" onclick={show}><Icon name="MapPin" size={16} />Show on map<span class="sr">{which}</span></button>
    {#if directions}<Ext cls="textbtn" href="https://www.google.com/maps/dir/?api=1&destination={ll.join(',')}">Directions<span class="sr">{which}</span></Ext>{/if}
    <button class="textbtn" onclick={copy}><Icon name="Copy" size={16} />Copy GPS<span class="sr">{which}</span></button></div></article>
