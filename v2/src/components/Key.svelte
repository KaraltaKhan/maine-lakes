<script module lang="ts">
  import { app } from '../lib/app.svelte';
  import { lookFor } from '../lib/style';
  /* at module level because phones show river swatches without ever mounting the key */
  $effect.root(() => { $effect(() => document.documentElement.style.setProperty('--river-line', lookFor(app.base).river)); });
</script>
<script lang="ts">
  import { CATEGORIES } from '../lib/data';
  import type { Kind } from '../lib/filters';
  const KEY: [Kind, string, string][] = [['cold', 'Coldwater', CATEGORIES.cold.color], ['mixed', 'Mixed', CATEGORIES.mixed.color], ['warm', 'Warmwater', CATEGORIES.warm.color], ['none', 'No principal fishery', CATEGORIES.none.color], ['rivers', 'Rivers', 'var(--river)']];
  const flip = (k: Kind) => { const f = app.filters; f.off = f.off.includes(k) ? f.off.filter(x => x !== k) : [...f.off, k]; };
</script>
<div class="key" role="group" aria-label="Map key. Turn each kind of water on or off.">
  {#each KEY as [k, name, color]}
    <button aria-pressed={!app.filters.off.includes(k)} onclick={() => flip(k)}><span class={['sw', k === 'rivers' && 'sw--line']} style:--c={color}></span>{name}</button>
  {/each}
</div>
