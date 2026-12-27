<script lang="ts">
  import { onMount } from 'svelte';
  import { app, type BaseId, type Sort } from '../../lib/app.svelte';
  import { CATEGORIES, COUNTIES, fmt, NUMBER_OPTIONS, type Category, type Water } from '../../lib/data';
  import { lakeOnly, riverOnly } from '../../lib/filters';
  import { BASES } from '../../lib/style';
  import Check from '../ui/Check.svelte';
  import Combo from '../ui/Combo.svelte';
  import FishList from './FishList.svelte';
  import Icon from '../ui/Icon.svelte';
  import More from './More.svelte';
  import WaterList from './WaterList.svelte';

  const TITLES = { explore: 'Explore waters', species: 'Species', access: 'Access', layers: 'Layers', more: 'More' };
  const f = $derived(app.filters), m = $derived(app.matches), section = $derived(app.section);
  const hasBook = $derived(!!app.index?.rivers.some(r => r.book)); /* the build can leave the guide book out */
  let more = $state(false), quick = $state(0), aside: HTMLElement;
  $effect(() => { app.resets; more = false; });
  /* opening the panel moves focus into it; closing it gives focus back to its button */
  $effect(() => {
    section;
    const a = document.activeElement;
    if (a?.matches('.navtab,#peek') || (app.mobile && a === document.body)) aside.focus({ preventScroll: true });
  });
  onMount(() => () => {
    const s = app.section;
    queueMicrotask(() => { if (!app.panelOpen && !app.selected && !app.filtersOpen && document.activeElement === document.body) document.querySelector<HTMLElement>(`#nav-${s}`)?.focus(); });
  });

  const river = $derived(app.list === 'rivers');
  const found = $derived<Water[]>(river ? m.rivers : m.lakes);
  const total = $derived(found.reduce((n, w) => n + (w.size ?? 0), 0));
  const deepest = $derived(m.lakes.reduce((n, l) => Math.max(n, l.depth ?? 0), 0));
  const SORTS = $derived<[Sort, string][]>([['size', river ? 'Longest first' : 'Largest first'], ['az', 'Name A–Z'], ...(river ? [] : [['depth', 'Deepest first'] as [Sort, string]]), ...(app.query.trim() ? [['best', 'Best match'] as [Sort, string]] : [])]);
  const sort = $derived(SORTS.some(([s]) => s === app.sort) ? app.sort : 'size');
  const items = $derived(sort === 'best' ? found : [...found].sort(sort === 'az' ? (a, b) => a.name.localeCompare(b.name)
    : sort === 'depth' ? (a, b) => ((b as { depth?: number }).depth ?? 0) - ((a as { depth?: number }).depth ?? 0) : (a, b) => (b.size ?? 0) - (a.size ?? 0)));
  function close() { const s = section; app.panelOpen = false; document.querySelector<HTMLElement>(`#nav-${s}`)?.focus(); }
  function results() { app.section = 'explore'; app.panelOpen = !app.mobile; app.zoomToMatches(); }
</script>

{#snippet markers()}
  <Check sw label="Boat launches" on={app.marks.sites} set={v => app.marks.sites = v} />
  {#if hasBook}<Check sw label="River sections" on={app.marks.sections} set={v => app.marks.sections = v} />{/if}
  <Check sw label="Dams" on={app.marks.dams} set={v => app.marks.dams = v} />
  <p class="sub">Dams appear from zoom 10 and launches from 11. Zoom in, or select a water to see its own.</p>
{/snippet}

<aside id="panel" aria-label={TITLES[section]} tabindex="-1" bind:this={aside}>
  <div class="grip"></div>
  <div class="panelhead"><h1>{TITLES[section]}</h1><button class="mclose iconbtn" aria-label="Close panel" title="Close panel" onclick={close}><Icon name="X" /></button></div>
  {#if section === 'explore'}
    <div class="explorebar">
      <div class="tabs"><button aria-pressed={!river} onclick={() => app.list = 'lakes'}>Lakes<span>{fmt(m.lakes.length)}</span></button><button aria-pressed={river} onclick={() => app.list = 'rivers'}>Rivers<span>{fmt(m.rivers.length)}</span></button></div>
      <button class="more" aria-controls="quickFilters" aria-expanded={more} onclick={() => more = !more}><Icon name="SlidersHorizontal" />More filters<Icon name="ChevronDown" /></button>
    </div>
    <div id="quickFilters" class="quickwrap" aria-hidden={!more} inert={!more} style:height="{more ? quick : 0}px"><div class="block quick" bind:offsetHeight={quick}>
      <Combo label="County" value={f.county} set={c => app.setCounty(c)} options={[['', 'All counties'], ...COUNTIES.map((c): [string, string] => [c, c])]} />
      <Combo label="Stocked" value={f.stocked} set={n => f.stocked = n} options={[[0, 'Any'], ...NUMBER_OPTIONS.stocked]} />
      {#if river}<Check label="Has a dam" on={f.dam} set={v => app.only('rivers', { dam: v })} />
      {:else}<Combo label="Surface area" value={f.minAcres} set={n => app.only('lakes', { minAcres: n })} options={[[0, 'Any'], ...NUMBER_OPTIONS.minAcres]} />
        <Combo label="Max depth" value={f.minDepth} set={n => app.only('lakes', { minDepth: n })} options={[[0, 'Any'], ...NUMBER_OPTIONS.minDepth]} />{/if}
      <Check label="Public launch or access point" on={f.launch} set={v => f.launch = v} />
      <button class="textbtn" onclick={e => { e.stopPropagation(); if (app.mobile) app.panelOpen = false; app.filtersOpen = true; }}>All filters</button></div></div>
    <div class="listhead"><div class="summary"><span>{river ? `${fmt(Math.round(total))} total miles` : `${fmt(Math.round(total))} acres`}</span>{#if !river && deepest}<span>{fmt(Math.round(deepest))} ft max</span>{/if}</div>
      <label class="sort">{SORTS.find(([s]) => s === sort)![1]}<Icon name="ChevronDown" size={15} /><select aria-label="Sort waters" value={sort} onchange={e => app.sort = e.currentTarget.value as Sort}>{#each SORTS as [s, t]}<option value={s}>{t}</option>{/each}</select></label></div>
    {#if items.length || !app.index}<WaterList {items} label={river ? 'Rivers' : 'Lakes'} />
    {:else}<div id="list"><div class="empty"><Icon name="SearchX" /><h3>No {river ? 'rivers' : 'lakes'} match</h3><p>{river && lakeOnly(f) ? 'A lakes-only filter is on.' : !river && riverOnly(f) ? 'A rivers-only filter is on.' : 'Try another water name or clear a filter.'}</p><button class="outline" onclick={() => app.reset()}>Reset filters</button></div></div>{/if}
  {:else}
    {#key section}<div class="scroller">
      {#if section === 'more'}<More />
      {:else if section === 'species'}
        <section class="block"><h3>Fish species</h3><FishList /></section>
        <section class="block">
          <Check label="Principal game fish only" disabled={!f.species.length} on={f.principal} set={v => app.only('lakes', { principal: v })} />
          <Check label="Native brook trout water" on={f.heritage} set={v => app.only('lakes', { heritage: v })} />
          <Combo label="Stocked" value={f.stocked} set={n => f.stocked = n} options={[[0, 'Any'], ...NUMBER_OPTIONS.stocked]} />
          <p class="sub">Principal game fish and native brook trout are recorded for lakes only.</p></section>
      {:else if section === 'access'}
        <section class="block"><h3>Filter waters</h3><Check label="Public launch or access point" on={f.launch} set={v => f.launch = v} /><Check label="River with a dam" on={f.dam} set={v => app.only('rivers', { dam: v })} /></section>
        <section class="block"><h3>Map markers</h3>{@render markers()}</section>
        <section class="block"><p class="sub">Choose a marker on the map to see its location and water details. Confirm public access and facilities before visiting. A water without a listed launch may still have private, town or unimproved access.</p></section>
      {:else}
        <section class="block"><h3>Basemap</h3><div class="basemaps">{#each Object.entries(BASES) as [id, name]}<button aria-pressed={app.base === id} onclick={() => app.base = id as BaseId}><span class="tile {name}"></span>{name}</button>{/each}</div></section>
        <section class="block"><h3>Lake fisheries</h3>{#each Object.entries(CATEGORIES) as [k, c]}<Check sw label={c.name} dot={c.color} count={fmt(app.counts.cat[k as Category])} on={!f.off.includes(k as Category)} set={v => app.setOff(k as Category, v)} />{/each}</section>
        <section class="block"><h3>Map features</h3><Check sw label="Rivers & streams" on={!f.off.includes('rivers')} set={v => app.setOff('rivers', v)} /><Check sw label="Map names" on={app.marks.labels} set={v => app.marks.labels = v} />{@render markers()}</section>
      {/if}
    </div>{/key}
    <div class="foot"><button class="primary wide" onclick={results}>Show {app.summary}</button></div>
  {/if}
</aside>
