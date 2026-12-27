<script lang="ts">
  import Drawer from './components/Drawer.svelte';
  import Key from './components/Key.svelte';
  import Icon from './components/Icon.svelte';
  import MapView from './components/MapView.svelte';
  import Panel from './components/Panel.svelte';
  import { app, type Section } from './lib/app.svelte';

  const PARTS: [Section, string][] = [['explore', 'Waters'], ['species', 'Fish'], ['access', 'Access'], ['layers', 'Map']];
  let stageHeight = $state(600), drawerHeight = $state(0);
  let typed = $state(''), timer: ReturnType<typeof setTimeout> | undefined;

  app.load();
  $effect(() => { clearTimeout(timer); typed = app.query; return () => clearTimeout(timer); });
  $effect(() => { app.writeUrl(); });
  $effect(() => { if (app.matches.rivers.some(r => !r.tier)) app.loadQuietGlyphs(); });
  $effect(() => {
    app.toastId;
    if (!app.toast) return;
    const t = setTimeout(() => { app.toast = ''; }, 6000);
    return () => clearTimeout(t);
  });
  $effect(() => { document.title = (app.selected ? app.selected.name + ' | ' : '') + 'Maine Lakes: Interactive Fishing Atlas'; });
  $effect(() => { document.documentElement.style.setProperty('--drawer-h', (app.selected && app.mobile ? drawerHeight : 0) + 'px'); });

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
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (app.mobile && app.section) app.section = null;
    else if (app.selected) app.close();
  }
</script>

<svelte:window {onkeydown} />

{#snippet search()}
  <div class="search"><Icon name="search" /><input id="search" type="search" placeholder="Search lakes, rivers, fish" aria-label="Search by name, MIDAS number, county or species" autocomplete="off" enterkeyhint="search"
    bind:value={typed} oninput={() => { clearTimeout(timer); timer = setTimeout(runSearch, 150); }} onkeydown={searchKey}></div>
{/snippet}
{#snippet nav()}
  <nav class="nav" aria-label="Atlas sections">
    {#each PARTS as [id, name]}
      <button id="nav-{id}" aria-controls={!app.mobile || app.section === id ? 'panel' : undefined} aria-expanded={app.mobile ? app.section === id : undefined} aria-current={(app.section ?? (app.mobile ? null : 'explore')) === id ? 'true' : undefined}
        onclick={() => { app.section = app.mobile && app.section === id ? null : id; if (app.mobile && app.section && app.snap === 'full') app.snap = 'peek'; }}>
        <Icon name={id} />{name}{#if id === 'explore' && app.mobile && app.active.length}<span class="badge">{app.active.length}<span class="sr"> filters on</span></span>{/if}</button>
    {/each}
  </nav>
{/snippet}

<a class="skip" href="#map" onclick={e => { e.preventDefault(); document.querySelector<HTMLElement>('#map canvas')?.focus(); }}>Skip to map</a>
<div class="app">
  {#if !app.mobile}
    <aside class="side" aria-label="Find a water" inert={app.covering && !!app.selected}>
      <div class="brand"><svg viewBox="-2 -2 35 64" aria-hidden="true"><path d="M30 42L31 40L24 36L23 38L23 37L20 35L22 32L23 33L27 28L26 27L28 26L25 23L25 25L23 24L23 27L22 26L21 31L18 29L14 31L14 25L14 29L10 26L9 28L8 27L7 24L10 26L10 21L13 17L15 15L18 17L17 14L19 14L18 7L20 4L18 2L14 5L12 0L8 0L12 6L11 8L9 7L11 10L10 14L9 15L10 17L9 18L7 17L5 17L4 14L2 13L4 15L4 20L0 20L3 22L1 23L3 25L4 27L8 29L8 33L10 32L13 34L11 33L12 36L10 40L11 43L14 42L12 46L17 52L16 54L17 53L16 55L20 54L20 60L21 58L21 60L23 60L22 56L25 52L21 51L21 48L24 47L27 50L24 45L27 43L29 44L29 41L30 42Z" /></svg><h1>Maine Lakes</h1></div>
      {@render search()}
      {@render nav()}
      <Panel />
    </aside>
  {/if}
  <main class="stage" bind:clientHeight={stageHeight}>
    {#if app.mobile}<h1 class="sr">Maine Lakes</h1>{/if}
    <MapView {drawerHeight} />
    {#if app.mobile}{@render search()}{:else}<Key />{/if}
    {#if app.mobile && app.section}<Panel />{/if}
    {#if app.selected}<Drawer w={app.selected} {stageHeight} bind:height={drawerHeight} />{/if}
    {#if app.failed}<div class="failed" role="alert"><p>The lake and river data could not load.</p><button class="btn btn--solid" onclick={() => app.load()}>Try again</button></div>{/if}
    {#if app.toast}{#key app.toastId}<div class="toast" role="status"><span>{app.toast}</span><button class="btn btn--icon" aria-label="Dismiss" onclick={() => app.toast = ''}><Icon name="x" /></button></div>{/key}{/if}
  </main>
  {#if app.mobile}{@render nav()}{/if}
</div>
<p class="sr" role="status">{app.summary}</p>
