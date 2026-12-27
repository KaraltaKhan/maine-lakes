<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { app, type Snap } from '../lib/app.svelte';
  import { CATEGORIES, colorOf, COUNTIES, isLake, loadDetail, type LakeDetail, type RiverDetail, type Water } from '../lib/data';
  import FitName from './FitName.svelte';
  import Icon from './Icon.svelte';
  import LakeInfo from './LakeInfo.svelte';
  import RiverInfo from './RiverInfo.svelte';
  import Shape from './Shape.svelte';

  let { w, stageHeight, height = $bindable() }: { w: Water; stageHeight: number; height: number } = $props();
  const PARTS = [['fish', 'Fish'], ['access', 'Access'], ['rules', 'Rules'], ['stocking', 'Stocking'], ['water', 'Water']];
  const SNAPS: Snap[] = ['peek', 'half', 'full'];
  let tries = $state(0), headHeight = $state(70);
  let title = $state<HTMLElement>(), body = $state<HTMLElement>();
  let drag = $state.raw<{ y: number; from: number; now: number; moved: boolean } | null>(null);

  const heightOf = (s: Snap) => {
    const peek = headHeight + 4;
    return s === 'peek' ? peek : s === 'half' ? Math.max(peek, Math.min(Math.round(stageHeight * 0.52), 440)) : Math.max(peek, stageHeight - (app.mobile ? 64 : 40));
  };
  $effect.pre(() => { height = drag?.moved ? drag.now : heightOf(app.snap); });
  const detail = $derived.by(() => { tries; return loadDetail(w); });

  const sub = $derived.by(() => {
    const maine = w.cty.filter(c => COUNTIES.includes(c));
    const county = [maine.length && maine.join(' / ') + (maine.length > 1 ? ' Counties' : ' County'), ...w.cty.filter(c => !COUNTIES.includes(c))].filter(Boolean).join(', ');
    return [isLake(w) ? CATEGORIES[w.cat].one : 'River or stream', county, !isLake(w) && w.approx && 'position approximate'].filter(Boolean).join(', ');
  });

  /* give focus back to where it was when the drawer closes */
  let section: HTMLElement, from: HTMLElement | null = null;
  onMount(() => () => {
    /* after the side column stops being inert; on mobile fall back to the map so the keyboard stays hidden */
    queueMicrotask(() => (from?.isConnected ? from : document.querySelector<HTMLElement>('.vlist [tabindex="0"]') ?? (app.mobile ? document.querySelector<HTMLElement>('#map canvas') : document.getElementById('search')))?.focus({ preventScroll: true }));
  });
  $effect.pre(() => {
    w;
    const a = document.activeElement as HTMLElement | null;
    if (a && a !== document.body && !section?.contains(a)) from = a;
  });
  $effect(() => { w; tick().then(() => { title?.focus({ preventScroll: true }); body?.scrollTo(0, 0); }); });

  /* on phones the sheet slides; on wider screens it is a fixed column */
  function pointerdown(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (!app.mobile || e.button || (e.target as HTMLElement).closest('button:not(.grip)')) return;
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
  const jump = (id: string) => document.getElementById('part-' + id)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  const shut = $derived(app.mobile && app.snap === 'peek');
</script>

<section bind:this={section} inert={app.mobile && !!app.section} class={['drawer', drag?.moved && 'is-dragging', isLake(w) && w.cat === 'warm' && 'is-bright']} style:--c={colorOf(w)} aria-labelledby="dName">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="drawer__head" bind:offsetHeight={headHeight} onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={() => drag = null}>
    {#if app.mobile}<button class="grip" aria-label="Resize details. Use the up and down arrow keys." onkeydown={gripKey}></button>{/if}
    <div class="drawer__bar"><p>{sub}</p>
      {#if app.mobile}<button class="btn btn--icon" aria-label={shut ? 'Expand details' : 'Collapse details'} onclick={() => app.snap = shut ? 'half' : 'peek'}><Icon name="down" flip={shut} /></button>{/if}
      <button class="btn btn--icon" aria-label="Close details" onclick={() => app.close()}><Icon name="x" /></button></div>
    <FitName id="dName" name={w.name} bind:el={title} />
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="drawer__body" role="region" tabindex="0" aria-label="Details" bind:this={body} inert={shut}>
    {#await detail}
      <p class="note loading">Loading details…</p>
    {:then d}
      {#if d.outline}<Shape o={d.outline} line={!isLake(w)} name={w.name} />{/if}
      <div class="jump" role="group" aria-label="Jump to">{#each PARTS as [id, name]}<button onclick={() => jump(id)}>{name}</button>{/each}</div>
      <div class="facts">
        {#if isLake(w)}<LakeInfo {w} d={d as LakeDetail} />{:else}<RiverInfo {w} d={d as RiverDetail} />{/if}
      </div>
    {:catch}
      <div class="facts"><p class="warn">The details and rules for this water could not load. Do not take that to mean there are none.</p>
      <button class="btn" style="margin-top:12px" onclick={() => tries++}>Try again</button></div>
    {/await}
  </div>
</section>
