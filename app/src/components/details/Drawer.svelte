<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { app, type Snap } from '../../lib/app.svelte';
  import { CATEGORIES, closureOf, colorOf, COUNTIES, forgetDetails, isLake, LAWBOOK_URL, LAWS_ALT_URL, LAWS_URL, loadDetail, midas, type LakeDetail, type RiverDetail, type Water } from '../../lib/data';
  import { sideways } from '../../lib/layout';
  import Ext from '../ui/Ext.svelte';
  import Icon from '../ui/Icon.svelte';
  import LakeInfo from './LakeInfo.svelte';
  import RiverInfo from './RiverInfo.svelte';
  import Warning from '../ui/Warning.svelte';
  import { clock } from './clock.svelte';

  let { w }: { w: Water } = $props();
  const TABS = ['Overview', 'Regulations', 'Stocking', 'Access'], SNAPS: Snap[] = ['peek', 'half', 'full'];
  let tries = $state(0), el: HTMLElement, body = $state<HTMLElement>(), closer: HTMLButtonElement;
  let drag = $state.raw<{ y: number; from: number; now: number; moved: boolean; grip: boolean } | null>(null);
  const detail = $derived.by(() => { tries; return loadDetail(w); });
  const level = $derived(SNAPS.indexOf(app.snap));
  const now = clock();
  const closure = $derived(closureOf(w, now()));

  /* one quiet announcement for loading, failure and closure */
  let load = $state<'loading' | 'ok' | 'failed'>('loading'), broke = $state(false);
  $effect(() => {
    const p = detail;
    load = 'loading'; broke = false;
    p.then(() => { if (p === detail) load = 'ok'; }, () => { if (p === detail) load = 'failed'; });
  });
  const status = $derived.by(() => {
    const shut = closure && !closure.whole ? ` ${closure.title}.` : ''; /* the page status says a whole closure */
    if (broke || load === 'failed') return `${w.name}. Water details and rules could not load.${shut}`;
    if (load === 'loading') return `Loading details for ${w.name}.`;
    return shut && `${w.name}.${shut}`;
  });
  function retry(reset?: () => void) { forgetDetails(); broke = false; tries++; reset?.(); }
  const sub = $derived.by(() => {
    const maine = w.cty.filter(c => COUNTIES.includes(c));
    const county = [maine.length && maine.join(' / ') + (maine.length > 1 ? ' Counties' : ' County'), ...w.cty.filter(c => !COUNTIES.includes(c))].filter(Boolean).join(', ');
    return [isLake(w) ? CATEGORIES[w.cat].name : 'River or stream', county, isLake(w) ? 'MIDAS\u00a0' + midas(w.id) : w.approx && 'Position approximate'].filter(Boolean).join(' · ');
  });

  /* give focus back to the control the water was opened from */
  let from: HTMLElement | null = null, last: Water;
  const row = () => document.querySelector<HTMLElement>(`#list .row[data-id="${last.id}"]`);
  function giveBack(frames: number) {
    const a = document.activeElement;
    /* already somewhere of its own; the reopened panel takes focus first, but the row is better */
    if (a && a !== document.body && a.isConnected && !(a.id === 'panel' && app.openedFrom === 'list')) return;
    const opener = app.openedFrom === 'list' ? row() : app.openedFrom === 'search' ? document.querySelector<HTMLElement>('#query') : null;
    /* the list comes back a moment after the sheet goes */
    if (!opener && app.openedFrom === 'list' && frames) { requestAnimationFrame(() => giveBack(frames - 1)); return; }
    (opener ?? (from?.isConnected && from.tagName !== 'INPUT' ? from : document.querySelector<HTMLElement>('#chart canvas')))?.focus({ preventScroll: true });
  }
  onMount(() => () => { queueMicrotask(() => giveBack(5)); });
  $effect.pre(() => {
    last = w;
    const a = document.activeElement as HTMLElement | null;
    if (a && a !== document.body && !el?.contains(a)) from = a;
  });
  $effect(() => { w; tick().then(() => { closer?.focus({ preventScroll: true }); body?.scrollTo(0, 0); }); });

  function resize(to: number) {
    app.snap = SNAPS[Math.max(0, Math.min(2, to))];
    if (app.snap !== 'full' && !app.point) app.show(w); /* a chosen point stays in view */
  }
  function toRules() { app.tab = 1; if (!level) resize(1); }
  function pointerdown(e: PointerEvent & { currentTarget: HTMLElement }) {
    const t = e.target as HTMLElement;
    if (e.button || sideways() || t.closest('.dactions, .closure')) return; /* sideways it is a column beside the map */
    drag = { y: e.clientY, from: el.offsetHeight, now: 0, moved: false, grip: !!t.closest('.handle') };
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
    else if (d.grip || !level) /* the capture moves pointerup off the grip */ resize(level === 2 ? 1 : level + 1);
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

<div id="drawer" role="region" aria-label={closure ? `Water details. ${closure.title}` : 'Water details'} data-height={level} style:height={drag?.moved ? drag.now + 'px' : null} bind:this={el}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="dh" onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={() => drag = null}>
    <button role="slider" class="handle" aria-label="Resize water details" aria-valuemin="0" aria-valuemax="2" aria-valuenow={level} aria-valuetext={['Title only', 'Half height', 'Full height'][level]} onkeydown={handleKey}><span></span></button>
    <div class="dhead"><div class="dname"><h2>{w.name}</h2><p><span class="dot" style:--color={colorOf(w)}></span>{sub}</p></div>
      <div class="dactions">{#if !app.mobile}<button class="iconbtn" aria-label="Share water" title="Share water" onclick={() => app.dialog = 'share'}><Icon name="Share2" /></button>{/if}
        {#if level}<button class="iconbtn" aria-label="Lower details" title="Lower details" onclick={() => resize(level - 1)}><Icon name="ChevronDown" /></button>{/if}
        {#if level < 2}<button class="iconbtn" aria-label="Raise details" title="Raise details" onclick={() => resize(level + 1)}><Icon name="ChevronUp" /></button>{/if}
        <button class="iconbtn" bind:this={closer} aria-label="Close details" title="Close details" onclick={() => app.close()}><Icon name="X" /></button></div></div>
    {#if closure?.whole}<div class="closure"><Warning title={closure.title}><p>{closure.text}</p></Warning></div>
    {:else if closure}<button class="textbtn closure part" onclick={toRules}><Icon name="TriangleAlert" size={16} />{closure.title}</button>{/if}
  </div>
  {#if level}
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="dtabs" role="tablist" aria-label="Water information" onkeydown={tabKey}>{#each TABS as t, i}<button role="tab" aria-selected={app.tab === i} tabindex={app.tab === i ? 0 : -1} onclick={() => app.tab = i}>{t}</button>{/each}</div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="drawerbody" role="tabpanel" tabindex="0" aria-label={TABS[app.tab]} bind:this={body}>
      <!-- start afresh for each water, so one is never shown with another's details -->
      {#key w}<svelte:boundary onerror={e => { console.error(e); broke = true; }}>
        {#await detail}<p class="sub">Loading details…</p>
        {:then d}{#if isLake(w)}<LakeInfo {w} d={d as LakeDetail} />{:else}<RiverInfo {w} d={d as RiverDetail} />{/if}
        {:catch}{@render failure()}{/await}
        {#snippet failed(_, reset)}{@render failure(reset)}{/snippet}
      </svelte:boundary>{/key}
    </div>
  {/if}
  <p class="sr" role="status">{status}</p>
</div>

{#snippet failure(reset?: () => void)}<Warning title="Water details unavailable"><p>The details and rules for this water could not load. Do not take that to mean there are none.</p><p><Ext href={LAWS_URL}>Check current Maine laws</Ext></p><p><Ext href={LAWS_ALT_URL}>Another state address for the laws</Ext></p><p><Ext href={LAWBOOK_URL}>Law book (PDF)</Ext></p><button class="outline" onclick={() => retry(reset)}>Try again</button></Warning>{/snippet}
