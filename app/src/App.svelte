<script lang="ts">
  import { onMount } from 'svelte';
  import logo from './assets/logo.svg';
  import CookieBar from './components/CookieBar.svelte';
  import Dialogs from './components/Dialogs.svelte';
  import Drawer from './components/details/Drawer.svelte';
  import Filters from './components/panels/Filters.svelte';
  import Icon from './components/ui/Icon.svelte';
  import MapView from './components/MapView.svelte';
  import More from './components/panels/More.svelte';
  import Panel from './components/panels/Panel.svelte';
  import { app, type Section } from './lib/app.svelte';
  import { colorOf, LAWS_URL } from './lib/data';
  import type { IconName } from './lib/icons';
  import { privacy } from './lib/prefs.svelte';

  const PARTS: [Section, string, IconName][] = [['explore', 'Explore', 'Map'], ['species', 'Species', 'Fish'], ['access', 'Access', 'Sailboat'], ['layers', 'Layers', 'Layers'], ['more', 'More', 'Ellipsis']];
  let typed = $state(''), timer: ReturnType<typeof setTimeout> | undefined, input: HTMLInputElement;
  let showHits = $state(false), at = $state(-1), narrow = $state(innerWidth <= 370);
  const hits = $derived(app.suggestions);

  app.load();
  $effect(() => { clearTimeout(timer); typed = app.query; return () => clearTimeout(timer); });
  $effect(() => { app.writeUrl(); });
  $effect(() => { if (app.matches.rivers.some(r => !r.tier)) app.loadQuietGlyphs(); });
  $effect(() => {
    app.toastId;
    if (!app.toast) return;
    const t = setTimeout(() => { app.toast = ''; }, 5000);
    return () => clearTimeout(t);
  });
  $effect(() => { document.title = (app.selected ? app.selected.name + ' · ' : '') + 'Maine Lakes · Fishing Atlas'; });
  /* the stylesheet reads these two from the body */
  $effect(() => { document.body.classList.toggle('panelopen', app.panelOpen); });
  $effect(() => { document.body.classList.toggle('full', app.full); });
  onMount(() => {
    const change = () => { if (!document.fullscreenElement) app.full = false; };
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  });

  function runSearch() {
    clearTimeout(timer);
    app.query = typed; at = -1;
    app.sort = typed.trim() ? 'best' : 'size';
    if (typed.trim()) { if (!app.mobile) app.section = 'explore'; app.settleList(); }
  }
  function clearSearch() { typed = ''; runSearch(); showHits = false; }
  function searchKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && typed.trim()) {
      e.preventDefault(); runSearchKeeping();
      app.open(hits[Math.max(0, at)] ?? null); showHits = false; input.blur();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && showHits && hits.length) {
      e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % hits.length;
    }
  }
  /* Enter can come before the pause that starts a search */
  function runSearchKeeping() { if (typed !== app.query) runSearch(); }
  function home() { app.section = 'explore'; app.panelOpen = !app.mobile; app.reset(); }
  function onkeydown(e: KeyboardEvent) {
    if (app.dialog || e.defaultPrevented) return;
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); input.focus(); }
    if (e.key !== 'Escape') return;
    if (app.filtersOpen) { app.filtersOpen = false; document.querySelector<HTMLElement>('.headfilter')?.focus(); }
    else if (document.activeElement === input && (typed || showHits)) { e.preventDefault(); clearSearch(); }
    else if (app.selected) app.close();
    else if (app.mobile && app.panelOpen) app.panelOpen = false;
    else if (app.query) clearSearch();
  }
  function onpointerdown(e: PointerEvent) {
    const t = e.target as HTMLElement;
    if (!t.closest('.find')) showHits = false;
    if (app.filtersOpen && !t.closest('#filterpanel,.headfilter')) app.filtersOpen = false;
  }
  function toggleFilters() {
    showHits = false; app.filtersOpen = !app.filtersOpen;
    if (app.filtersOpen && app.mobile) { app.panelOpen = false; if (app.selected) app.close(); }
  }
</script>

<svelte:window {onkeydown} {onpointerdown} onresize={() => narrow = innerWidth <= 370} />

{#snippet brand(cls: string)}<button class={cls} aria-label="Maine Lakes Fishing Atlas, return to starting map" onclick={home}><img alt="" src={logo}><span>Maine Lakes<small>Fishing Atlas</small></span></button>{/snippet}

<a class="skip" href="#map" onclick={e => { e.preventDefault(); document.querySelector<HTMLElement>('#chart canvas')?.focus(); }}>Skip to map</a>
<nav aria-label="Atlas options">
  {@render brand('brand sidebrand')}
  {#each PARTS as [id, name, icon]}<button id="nav-{id}" data-nav={name} class={['navtab', id === 'more' && 'moretab']} aria-pressed={app.panelOpen && app.section === id} onclick={() => app.go(id)}><Icon name={icon} />{name}</button>{/each}
  <More side />
</nav>
<header class="bar">
  {@render brand('brand')}
  <div class="find">
    <div class="search"><Icon name="Search" /><input id="query" type="search" bind:this={input} bind:value={typed} autocomplete="off" enterkeyhint="search" placeholder={narrow ? 'Find waters' : app.mobile ? 'Search waters or fish' : 'Search waters, fish, county or ID'} aria-label="Search by water, species, county or MIDAS ID"
        role="combobox" aria-controls="suggestions" aria-expanded={showHits && !!app.query.trim()} aria-autocomplete="list" aria-activedescendant={showHits && at >= 0 ? 'opt' + at : undefined}
        oninput={() => { showHits = true; clearTimeout(timer); timer = setTimeout(runSearch, 150); }} onfocus={() => { showHits = true; app.filtersOpen = false; }} onkeydown={searchKey}>
      {#if typed}<button aria-label="Clear search" onclick={() => { clearSearch(); input.focus(); }}><Icon name="X" /></button>{:else}<kbd>/</kbd>{/if}</div>
    {#if showHits && app.query.trim() && app.index}<div id="suggestions" role="listbox" aria-label="Matching waters">
      {#each hits as w, i (w.id)}<button id="opt{i}" tabindex="-1" role="option" aria-selected={i === at} onclick={() => { showHits = false; app.open(w); }}><span class="dot" style:--color={colorOf(w)}></span>{w.name}<span>{w.cty.join(', ')}</span></button>
      {:else}<div class="block">No waters match. Try a shorter name.</div>{/each}</div>{/if}
  </div>
  <button class="headfilter" aria-label="Filters" aria-expanded={app.filtersOpen} onclick={toggleFilters}><Icon name="SlidersHorizontal" /><span>Filters</span>{#if app.active.length}<b id="badge">{app.active.length}</b>{/if}</button>
  <button class="reset" aria-label="Reset all" onclick={() => app.reset()}><Icon name="RotateCcw" /><span>Reset</span></button>
  <div class="space"></div>
  <a class="law" aria-label="Fishing laws" href={LAWS_URL} target="_blank" rel="noopener"><Icon name="BookOpen" />Fishing laws<Icon name="ExternalLink" size={15} /></a>
  <button class="share" aria-label="Share this map" onclick={() => app.dialog = 'share'}><Icon name="Share2" /><span>Share</span></button>
</header>
<main>
  <button id="peek" class="mobileonly" onclick={() => { app.section = 'explore'; app.panelOpen = true; }}><span>Explore waters<small>{app.summary}</small></span></button>
  {#if app.panelOpen}<Panel />{/if}
  <MapView onclear={() => { typed = ''; runSearch(); }}>{#if app.selected}<Drawer w={app.selected} />{/if}</MapView>
  {#if app.filtersOpen}<Filters />{/if}
</main>
{#if app.toast}{#key app.toastId}<div id="notice" class="float" role="status">{app.toast}</div>{/key}{/if}
<p class="sr" role="status">{app.summary}</p>
{#if !privacy.consent && app.index}<CookieBar />{/if}
<Dialogs />
{#if app.failed}<div id="load" role="alert"><h1>Atlas unavailable</h1><p>The lake and river data could not load.</p><button class="primary" onclick={() => app.load()}>Try again</button></div>
{:else if !app.index}<div id="load" role="status"><img src={logo} alt=""><h1>Maine Lakes</h1><p>Loading the fishing atlas…</p><progress></progress></div>{/if}
