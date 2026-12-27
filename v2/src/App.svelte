<script lang="ts">
  import Drawer from './components/Drawer.svelte';
  import Icon from './components/Icon.svelte';
  import MapView from './components/MapView.svelte';
  import Panel from './components/Panel.svelte';
  import { app, type Section } from './lib/app.svelte';
  import { COUNTIES } from './lib/data';

  const TILES: [Section, string][] = [['explore', 'Explore'], ['species', 'Species'], ['access', 'Access'], ['layers', 'Layers']];
  let collapsed = $state(innerWidth < 1360);
  let sheet = $state<HTMLDialogElement>(), stageHeight = $state(600), drawerHeight = $state(0);
  let typed = $state(''), timer: ReturnType<typeof setTimeout> | undefined;

  app.load();
  $effect(() => { typed = app.query; });
  $effect(() => { app.writeUrl(); });
  $effect(() => { if (app.filters.water !== 'all') app.list = app.filters.water; }); /* show the kind just picked */
  $effect(() => { document.title = (app.selected ? app.selected.name + ' | ' : '') + 'Maine Lakes: Interactive Fishing Atlas'; });
  $effect(() => { document.documentElement.style.setProperty('--drawer-h', (app.selected ? drawerHeight : 0) + 'px'); });

  function runSearch() {
    clearTimeout(timer);
    app.query = typed;
    if (typed.trim()) { app.section = 'explore'; app.settleList(); }
  }
  function searchKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && typed) { e.preventDefault(); e.stopPropagation(); typed = ''; runSearch(); }
    if (e.key !== 'Enter' || !typed.trim()) return;
    runSearch();
    app.open(app.matches[app.list][0] ?? null);
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented || sheet?.open) return;
    if (app.mobile && app.section) app.section = null;
    else if (app.selected) app.close();
  }
  function pickSpecies() { sheet?.close(); app.section = 'species'; }
</script>

<svelte:window {onkeydown} />

{#snippet filters()}
  <button class="btn" onclick={pickSpecies}>Species{#if app.filters.species.length}<span class="badge">{app.filters.species.length}</span>{/if}</button>
  <select aria-label="County" class={{ 'is-on': app.filters.county }} value={app.filters.county} onchange={e => app.setCounty(e.currentTarget.value)}>
    <option value="">All counties</option>{#each COUNTIES as c}<option value={c}>{c} County</option>{/each}</select>
  <select aria-label="Water type" class={{ 'is-on': app.filters.water !== 'all' }} bind:value={app.filters.water}>
    <option value="all">All waters</option><option value="lakes">Lakes and ponds</option><option value="rivers">Rivers and streams</option></select>
  <select aria-label="Access" class={{ 'is-on': app.filters.launch }} value={app.filters.launch ? '1' : ''} onchange={e => app.filters.launch = !!e.currentTarget.value}>
    <option value="">Any access</option><option value="1">Public access</option></select>
  <button class="btn" disabled={!app.active.length && !app.query} onclick={() => app.reset()}>Reset{#if app.active.length}<span class="badge">{app.active.length}</span>{/if}</button>
{/snippet}

<a class="skip" href="#map" onclick={e => { e.preventDefault(); document.querySelector<HTMLElement>('#map canvas')?.focus(); }}>Skip to map</a>
<div class="app">
  <nav class={['nav', collapsed && 'is-collapsed']} aria-label="Atlas sections">
    <div class="brand">
      <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3l8 10h-4l6 8h-4l5 7H9l5-7h-4l6-8h-4z" fill="#F7F6F0" /><path d="M4 31c4-2 7-2 11 0s7 2 11 0 7-2 10 0M9 36c3-1.5 5-1.5 8 0s6 1.5 9 0 4-1.5 6 0" fill="none" stroke="#6DB1CF" stroke-width="2.5" /></svg>
      <span>Maine Lakes</span>
    </div>
    <div class="tiles">
      {#each TILES as [id, name]}
        <button class="tile tile--{id}" aria-controls="panel" aria-expanded={app.section === id} onclick={() => { app.section = app.section === id ? null : id; if (app.mobile && app.section && app.snap === 'full') app.snap = 'peek'; }}><Icon name={id} /><span class="tile__label">{name}</span></button>
      {/each}
    </div>
    <button class="nav__toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onclick={() => collapsed = !collapsed}><Icon name="collapse" /><span>Collapse</span></button>
  </nav>

  <main class="main">
    <h1 class="sr">Maine Lakes: interactive fishing atlas</h1>
    <div class="toolbar">
      <div class="search"><Icon name="search" /><input id="search" type="search" placeholder="Search lakes, rivers, species" aria-label="Search by name, MIDAS number, county or species" autocomplete="off" enterkeyhint="search"
        bind:value={typed} oninput={() => { clearTimeout(timer); timer = setTimeout(runSearch, 150); }} onkeydown={searchKey}></div>
      {#if app.mobile}
        <button class="btn" onclick={() => sheet?.showModal()}><Icon name="filter" />Filters{#if app.active.length}<span class="badge">{app.active.length}</span>{/if}</button>
      {:else}<div class="filters" role="group" aria-label="Filters">{@render filters()}</div>{/if}
      <p class="matches" role="status">{app.summary}</p>
    </div>

    <div class={['stage', app.section && 'has-panel']} bind:clientHeight={stageHeight}>
      <MapView {drawerHeight} />
      {#if app.section}<Panel />{/if}
      {#if app.selected}<Drawer w={app.selected} {stageHeight} bind:height={drawerHeight} />{/if}
      {#if app.failed}<div class="failed" role="alert"><p>The lake and river data could not load.</p><button class="btn btn--solid" onclick={() => app.load()}>Try again</button></div>{/if}
    </div>
  </main>
</div>

{#if app.mobile}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <dialog class="sheet" bind:this={sheet} aria-label="Filters" onclick={e => { if (e.target === sheet) sheet?.close(); }}>
    <div class="sheet__head"><h2>Filters</h2><button class="btn btn--icon" aria-label="Close filters" onclick={() => sheet?.close()}><Icon name="x" /></button></div>
    {@render filters()}
    <button class="btn btn--solid" onclick={() => sheet?.close()}>Show {app.summary}</button>
  </dialog>
{/if}
{#if app.toast}<div class="toast" role="status"><span>{app.toast}</span><button class="btn btn--icon" aria-label="Dismiss" onclick={() => app.toast = ''}><Icon name="x" /></button></div>{/if}
