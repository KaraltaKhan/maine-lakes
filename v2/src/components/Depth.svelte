<script lang="ts">
  /* this lake's depth beside the deepest in the state, both to the same scale */
  import { app } from '../lib/app.svelte';
  import { fmt, type Lake } from '../lib/data';
  let { w, max, mean }: { w: Lake; max: number; mean: number | null } = $props();
  const deepest = $derived(app.deepest!);
  const pct = (n: number) => 100 * n / (deepest.depth || n) + '%';
</script>
<div class="depths">
  <div class="depths__col">
    <div class="depths__water" style:height={pct(max)}>{#if mean}<i style:top="{100 * mean / max}%"></i>{/if}</div>
  </div>
  <p><b>{fmt(max)} ft</b> at the deepest{#if mean}<br>{fmt(mean)} ft on average, the line across{/if}</p>
  {#if deepest !== w}
    <div class="depths__col"><div class="depths__water is-other" style:height="100%"></div></div>
    <p><b>{fmt(deepest.depth!)} ft</b> in {deepest.name}, the deepest in Maine</p>
  {/if}
</div>
