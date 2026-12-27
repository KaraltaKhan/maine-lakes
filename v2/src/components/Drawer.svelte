<script lang="ts" module>
  export type Tab = 'overview' | 'regulations' | 'stocking' | 'access';
</script>
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { app, type Snap } from '../lib/app.svelte';
  import { CATEGORIES, COUNTIES, isLake, loadDetail, midas, type LakeDetail, type RiverDetail, type Water } from '../lib/data';
  import Icon from './Icon.svelte';
  import LakeInfo from './LakeInfo.svelte';
  import RiverInfo from './RiverInfo.svelte';

  let { w, stageHeight, height = $bindable() }: { w: Water; stageHeight: number; height: number } = $props();
  const TABS: [Tab, string][] = [['overview', 'Overview'], ['regulations', 'Regulations'], ['stocking', 'Stocking'], ['access', 'Access']];
  const SNAPS: Snap[] = ['peek', 'half', 'full'];
  let tab = $state<Tab>('overview'), tries = $state(0), headHeight = $state(70);
  let title: HTMLElement, body = $state<HTMLElement>();
  let drag = $state.raw<{ y: number; from: number; now: number; moved: boolean } | null>(null);

  const heightOf = (s: Snap) => {
    const peek = headHeight + 4;
    return s === 'peek' ? peek : s === 'half' ? Math.max(peek, Math.min(Math.round(stageHeight * 0.46), 380)) : Math.max(peek, stageHeight - (app.mobile ? 64 : 40));
  };
  $effect.pre(() => { height = drag?.moved ? drag.now : heightOf(app.snap); });
  const detail = $derived.by(() => { tries; return loadDetail(w); });

  const sub = $derived.by(() => {
    const county = w.cty.length ? w.cty.join(' / ') + (w.cty.every(c => COUNTIES.includes(c)) ? ' County' : '') : '';
    return isLake(w)
      ? `${county}, ${CATEGORIES[w.cat].one.toLowerCase()}, MIDAS ${midas(w.id)}${w.aka ? '. Also listed as ' + w.aka.join(', ') : ''}`
      : [county, 'river or stream', w.id, w.approx && 'position approximate'].filter(Boolean).join(', ');
  });

  /* give focus back to where it was when the drawer closes */
  onMount(() => {
    const from = document.activeElement as HTMLElement | null;
    return () => { if (from?.isConnected) from.focus({ preventScroll: true }); };
  });
  $effect(() => { w; tick().then(() => { title?.focus({ preventScroll: true }); body?.scrollTo(0, 0); }); });

  function pointerdown(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.button || (e.target as HTMLElement).closest('button:not(.grip)')) return;
    drag = { y: e.clientY, from: height, now: height, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointermove(e: PointerEvent) {
    if (!drag) return;
    const dy = drag.y - e.clientY;
    if (!drag.moved && Math.abs(dy) < 5) return;
    drag = { ...drag, moved: true, now: Math.max(20, Math.min(heightOf('full'), drag.from + dy)) };
  }
  function pointerup() {
    const d = drag; drag = null;
    if (!d) return;
    if (!d.moved) { app.snap = app.snap === 'half' ? 'full' : 'half'; return; }
    if (d.now < heightOf('peek') * 0.65) return app.close();
    app.snap = SNAPS.reduce((a, b) => Math.abs(heightOf(b) - d.now) < Math.abs(heightOf(a) - d.now) ? b : a);
  }
  function gripKey(e: KeyboardEvent) {
    const by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); app.snap = app.snap === 'half' ? 'full' : 'half'; }
    else if (by) { e.preventDefault(); app.snap = SNAPS[Math.max(0, Math.min(2, SNAPS.indexOf(app.snap) + by))]; }
  }
  function tabKey(e: KeyboardEvent) {
    const i = TABS.findIndex(t => t[0] === tab), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: 3 }[e.key];
    if (n == null) return;
    e.preventDefault(); tab = TABS[(n + 4) % 4][0];
    document.getElementById('tab-' + tab)?.focus();
  }
</script>

<section class={['drawer', drag?.moved && 'is-dragging']} aria-labelledby="dName">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="drawer__head" bind:offsetHeight={headHeight} onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={() => drag = null}>
    <button class="grip" aria-label="Resize details. Use the up and down arrow keys." onkeydown={gripKey}></button>
    <div class="drawer__title"><h2 id="dName" tabindex="-1" bind:this={title} title={w.name}>{w.name}</h2><p>{sub}</p></div>
    <button class="btn btn--icon" aria-label={app.snap === 'peek' ? 'Expand details' : 'Collapse details'} onclick={() => app.snap = app.snap === 'peek' ? 'half' : 'peek'}><Icon name="down" flip={app.snap === 'peek'} /></button>
    <button class="btn btn--icon" aria-label="Close details" onclick={() => app.close()}><Icon name="x" /></button>
  </div>
  <div class="tabs" role="tablist" tabindex="-1" aria-label="Water details" inert={app.snap === 'peek'} onkeydown={tabKey}>
    {#each TABS as [id, name]}<button role="tab" id="tab-{id}" aria-controls="dBody" aria-selected={tab === id} tabindex={tab === id ? 0 : -1} onclick={() => { tab = id; body?.scrollTo(0, 0); }}>{name}</button>{/each}
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="drawer__body" id="dBody" role="tabpanel" tabindex="0" aria-labelledby="tab-{tab}" bind:this={body} inert={app.snap === 'peek'}>
    {#await detail}
      <p class="note">Loading details…</p>
    {:then d}
      {#if isLake(w)}<LakeInfo {w} d={d as LakeDetail} {tab} />{:else}<RiverInfo {w} d={d as RiverDetail} {tab} />{/if}
    {:catch}
      <p class="warn">The details and rules for this water could not load. Do not take that to mean there are none.</p>
      <button class="btn" style="margin-top:12px" onclick={() => tries++}>Try again</button>
    {/await}
  </div>
</section>
