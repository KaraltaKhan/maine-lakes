<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { app, type Snap } from '../../lib/app.svelte';
  import { CATEGORIES, colorOf, COUNTIES, isLake, loadDetail, midas, type LakeDetail, type RiverDetail, type Water } from '../../lib/data';
  import Ext from '../ui/Ext.svelte';
  import Icon from '../ui/Icon.svelte';
  import LakeInfo from './LakeInfo.svelte';
  import RiverInfo from './RiverInfo.svelte';
  import Warning from '../ui/Warning.svelte';
  import { LAWS_URL } from '../../lib/data';

  let { w }: { w: Water } = $props();
  const TABS = ['Overview', 'Regulations', 'Stocking', 'Access'], SNAPS: Snap[] = ['peek', 'half', 'full'];
  let tries = $state(0), el: HTMLElement, body = $state<HTMLElement>(), closer: HTMLButtonElement;
  let drag = $state.raw<{ y: number; from: number; now: number; moved: boolean } | null>(null);
  const detail = $derived.by(() => { tries; return loadDetail(w); });
  const level = $derived(SNAPS.indexOf(app.snap));
  const sub = $derived.by(() => {
    const maine = w.cty.filter(c => COUNTIES.includes(c));
    const county = [maine.length && maine.join(' / ') + (maine.length > 1 ? ' Counties' : ' County'), ...w.cty.filter(c => !COUNTIES.includes(c))].filter(Boolean).join(', ');
    return [isLake(w) ? CATEGORIES[w.cat].name : 'River or stream', county, isLake(w) ? 'MIDAS\u00a0' + midas(w.id) : w.approx && 'Position approximate'].filter(Boolean).join(' · ');
  });

  /* give focus back to where it was when the drawer closes */
  let from: HTMLElement | null = null;
  onMount(() => () => { queueMicrotask(() => (from?.isConnected && from.tagName !== 'INPUT' ? from : document.querySelector<HTMLElement>('#chart canvas'))?.focus({ preventScroll: true })); });
  $effect.pre(() => {
    w;
    const a = document.activeElement as HTMLElement | null;
    if (a && a !== document.body && !el?.contains(a)) from = a;
  });
  $effect(() => { w; tick().then(() => { closer?.focus({ preventScroll: true }); body?.scrollTo(0, 0); }); });

  function resize(to: number) {
    app.snap = SNAPS[Math.max(0, Math.min(2, to))];
    if (app.snap !== 'full') app.show(w);
  }
  const sideways = () => app.mobile && innerHeight <= 610; /* there it is a column beside the map */
  function pointerdown(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.button || sideways() || (e.target as HTMLElement).closest('.dactions')) return;
    drag = { y: e.clientY, from: el.offsetHeight, now: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointermove(e: PointerEvent) {
    if (!drag) return;
    const dy = drag.y - e.clientY;
    if (drag.moved || Math.abs(dy) > 5) drag = { ...drag, moved: true, now: Math.max(80, Math.min(el.parentElement!.clientHeight - 18, drag.from + dy)) };
  }
  function pointerup(e: PointerEvent) {
    const d = drag; drag = null;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (Math.abs(dy) > 28) resize(level + Math.sign(dy));
    else if ((e.target as HTMLElement).closest('.handle') || !level) resize(level === 2 ? 1 : level + 1);
  }
  function handleKey(e: KeyboardEvent) {
    const to = { ArrowUp: level + 1, ArrowDown: level - 1, End: 2, Home: 0, Enter: (level + 1) % 3 }[e.key];
    if (to != null) { e.preventDefault(); resize(to); }
  }
  function tabKey(e: KeyboardEvent & { currentTarget: HTMLElement }) {
    const by = { ArrowRight: 1, ArrowLeft: 3 }[e.key], list = e.currentTarget;
    if (!by) return;
    e.preventDefault(); app.tab = (app.tab + by) % 4;
    tick().then(() => list.querySelector<HTMLElement>('[aria-selected=true]')?.focus());
  }
  $effect(() => { app.tab; body?.scrollTo(0, 0); });
</script>

<div id="drawer" role="region" aria-label="Water details" data-height={level} style:height={drag?.moved ? drag.now + 'px' : null} bind:this={el}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="dh" onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={() => drag = null}>
    <button role="slider" class="handle" aria-label="Resize water details" aria-valuemin="0" aria-valuemax="2" aria-valuenow={level} aria-valuetext={['Title only', 'Half height', 'Full height'][level]} onkeydown={handleKey}><span></span></button>
    <div class="dhead"><div class="dname"><h2>{w.name}</h2><p><span class="dot" style:--color={colorOf(w)}></span>{sub}</p></div>
      <div class="dactions">{#if !app.mobile}<button class="iconbtn" aria-label="Share water" title="Share water" onclick={() => app.dialog = 'share'}><Icon name="Share2" /></button>{/if}
        {#if level}<button class="iconbtn" aria-label="Lower details" title="Lower details" onclick={() => resize(level - 1)}><Icon name="ChevronDown" /></button>{/if}
        {#if level < 2}<button class="iconbtn" aria-label="Raise details" title="Raise details" onclick={() => resize(level + 1)}><Icon name="ChevronUp" /></button>{/if}
        <button class="iconbtn" bind:this={closer} aria-label="Close details" title="Close details" onclick={() => app.close()}><Icon name="X" /></button></div></div>
  </div>
  {#if level}
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="dtabs" role="tablist" aria-label="Water information" onkeydown={tabKey}>{#each TABS as t, i}<button role="tab" aria-selected={app.tab === i} tabindex={app.tab === i ? 0 : -1} onclick={() => app.tab = i}>{t}</button>{/each}</div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="drawerbody" role="tabpanel" tabindex="0" aria-label={TABS[app.tab]} bind:this={body}>
      <!-- start afresh for each water, so one is never shown with another's details -->
      {#key w}{#await detail}<p class="sub">Loading details…</p>
      {:then d}{#if isLake(w)}<LakeInfo {w} d={d as LakeDetail} />{:else}<RiverInfo {w} d={d as RiverDetail} />{/if}
      {:catch}<Warning title="Water details unavailable"><p>The details and rules for this water could not load. Do not take that to mean there are none.</p><p><Ext href={LAWS_URL}>Check current Maine laws</Ext></p><button class="outline" onclick={() => tries++}>Try again</button></Warning>{/await}{/key}
    </div>
  {/if}
</div>
