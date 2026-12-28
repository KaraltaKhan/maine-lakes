<script lang="ts">
  /* the water's outline, drawn stroke by stroke when it opens; north up, with a true scale bar */
  import type { Outline } from '../../lib/data';
  let { o, line = false, name, color }: { o: Outline; line?: boolean; name: string; color: string } = $props();
  let width = $state(220), height = $state(150);
  const scale = $derived(Math.min(width / Math.max(o.w, 1), height / Math.max(o.h, 1)) || 1); /* pixels to a drawing unit */
  const pxPerMile = $derived(scale * Math.max(o.w, o.h) / o.mi);
  const STEPS: [number, string][] = [[20, '20 miles'], [10, '10 miles'], [5, '5 miles'], [2, '2 miles'], [1, '1 mile'], [0.5, '½ mile'], [0.25, '¼ mile'], [500 / 5280, '500 ft'], [200 / 5280, '200 ft'], [100 / 5280, '100 ft'], [50 / 5280, '50 ft'], [20 / 5280, '20 ft'], [10 / 5280, '10 ft'], [5 / 5280, '5 ft']];
  const bar = $derived(o.mi > 0 ? STEPS.find(([mi]) => mi * pxPerMile <= Math.min(90, width * 0.4)) : undefined);
</script>
<div class="outlined" style:--color={color}>
  <div class="drawn">
    <!-- measured inside the padding, so the scale bar matches the drawing -->
    <div style="height:100%" bind:clientWidth={width} bind:clientHeight={height}>{#key o}<svg class={{ line }} viewBox="0 0 {Math.max(o.w, 1)} {Math.max(o.h, 1)}" role="img" aria-label="Outline of {name}, north up"><path d={o.d} pathLength="1" stroke-width={(line ? 3 : 1.6) / scale} /></svg>{/key}</div>
  </div>
  {#if bar}<p class="truescale"><span style:width="{bar[0] * pxPerMile}px"></span>{bar[1]}</p>{/if}
</div>
