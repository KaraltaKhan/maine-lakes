<script lang="ts">
  import { app, type BaseId } from '../lib/app.svelte';
  import { CATEGORIES, COUNTIES, fmt, NUMBER_OPTIONS, plural, type Category } from '../lib/data';
  import { lakeOnly, riverOnly, type Kind } from '../lib/filters';
  import { BASES } from '../lib/style';
  import Icon from './Icon.svelte';
  import Legal from './Legal.svelte';
  import Switch from './Switch.svelte';
  import WaterList from './WaterList.svelte';

  const TITLES = { explore: 'Waters', species: 'Fish', access: 'Access', layers: 'Map' };
  const FISH = ['Landlocked salmon', 'Brook trout', 'Lake trout', 'Brown trout', 'Rainbow trout', 'Splake', 'Arctic charr', 'Lake whitefish', 'Cusk',
    'Smallmouth bass', 'Largemouth bass', 'Chain pickerel', 'Northern pike', 'White perch', 'Yellow perch', 'Black crappie', 'Muskellunge'];
  const section = $derived(app.section ?? 'explore'); /* the desktop column is never empty */
  const f = $derived(app.filters), m = $derived(app.matches);
  let bodyEl = $state<HTMLDivElement>();
  $effect(() => { section; if (bodyEl) bodyEl.scrollTop = 0; });

  const counts = $derived(app.counts);
  const hasBook = $derived(!!app.index?.rivers.some(r => r.book)); /* the build can leave the guide book out */
  /* the main game fish, then anything else reported in several rivers */
  const fish = $derived.by(() => {
    const names = app.index?.species ?? [];
    const main = FISH.map(n => names.indexOf(n)).filter(i => i >= 0);
    const extra = names.map((_, i) => i).filter(i => (counts.rivers[i] ?? 0) >= 3 && !main.includes(i) && !/^atlantic/i.test(names[i]));
    return [...main, ...extra.sort((a, b) => counts.rivers[b] - counts.rivers[a])];
  });
  /* every other species, most widespread first */
  const rest = $derived.by(() => {
    const total = (i: number) => (counts.lakes[i] ?? 0) + (counts.rivers[i] ?? 0);
    return (app.index?.species ?? []).map((_, i) => i).filter(i => total(i) && !fish.includes(i)).sort((a, b) => total(b) - total(a));
  });
  const nameOf = (i: number) => app.index!.species[i] === 'Bass' ? 'Bass (kind not recorded)' : app.index!.species[i];
  const deepest = $derived(m.lakes.reduce((n, l) => Math.max(n, l.depth ?? 0), 0));
  const setOff = (k: Kind, show: boolean) => { f.off = show ? f.off.filter(x => x !== k) : [...f.off, k]; };
  function close() { const s = app.section; app.section = null; document.querySelector<HTMLElement>(`#nav-${s}`)?.focus(); }
</script>

{#snippet pick(label: string, value: number, set: (n: number) => void, options: [number, string][])}
  <label class="pick"><span>{label}</span>
    <select {value} onchange={e => set(+e.currentTarget.value)}>{#each options as [v, t]}<option value={v}>{t}</option>{/each}</select>
  </label>
{/snippet}
{#snippet species(i: number)}
  <button class="opt" aria-pressed={f.species.includes(i)} onclick={() => app.toggleSpecies(i)}>
    <span class="opt__mark"></span><span>{nameOf(i)}</span>
    <span class="opt__n">{fmt(counts.lakes[i] ?? 0)}<span class="sr"> lakes</span></span><span class="opt__n">{fmt(counts.rivers[i] ?? 0)}<span class="sr"> rivers</span></span>
  </button>
{/snippet}
{#snippet markSwitches()}
  <Switch label="Boat launches" on={app.marks.sites} set={v => app.marks.sites = v} color="var(--ink)" mark="sw--dot" />
  {#if hasBook}<Switch label="River sections (book)" on={app.marks.sections} set={v => app.marks.sections = v} color="var(--ink)" mark="sw--ring" />{/if}
  <Switch label="Dams" on={app.marks.dams} set={v => app.marks.dams = v} color="var(--dam)" mark="sw--dot" />
{/snippet}

<section class="panel" id="panel" aria-labelledby="panelTitle">
  <div class="panel__head mobile-only"><h2 id="panelTitle">{TITLES[section]}</h2><button class="btn btn--icon" aria-label="Close panel" onclick={close}><Icon name="x" /></button></div>
  {#if app.active.length}
    <div class="tokens">{#each app.active as t (t.label)}<button class="token" aria-label="Remove filter: {t.label}" onclick={t.off}>{t.label}<Icon name="x" /></button>{/each}<button class="linkbtn" onclick={() => app.reset()}>Clear all</button></div>
  {/if}
  <div class={['panel__body', section === 'explore' && 'is-explore']} bind:this={bodyEl}>
    {#if section === 'explore'}
      <select class={['county', f.county && 'is-on']} aria-label="County" value={f.county} onchange={e => app.setCounty(e.currentTarget.value)}>
        <option value="">All of Maine</option>{#each COUNTIES as c}<option value={c}>{c} County</option>{/each}</select>
      <div class="seg" style="flex:none">
        <button aria-pressed={app.list === 'lakes'} onclick={() => app.list = 'lakes'}>Lakes <small>{fmt(m.lakes.length)}</small></button>
        <button aria-pressed={app.list === 'rivers'} onclick={() => app.list = 'rivers'}>Rivers <small>{fmt(m.rivers.length)}</small></button>
      </div>
      {#if app.list === 'lakes'}
        <details class="more" open={!!(f.minAcres || f.minDepth || f.clean || f.clear)}><summary>More lake filters<Icon name="down" /></summary>
          {@render pick('Size', f.minAcres, n => f.minAcres = n, [[0, 'Any'], ...NUMBER_OPTIONS.minAcres])}
          {@render pick('Max depth', f.minDepth, n => f.minDepth = n, [[0, 'Any'], ...NUMBER_OPTIONS.minDepth])}
          <Switch label="No invasive plants" on={f.clean} set={v => f.clean = v} />
          <Switch label="Crystal-clear water" on={f.clear} set={v => f.clear = v} />
        </details>
        <p class="note">{m.lakes.length ? `${fmt(Math.round(m.lakes.reduce((n, l) => n + (l.size ?? 0), 0)))} acres.${deepest ? ` Deepest: ${fmt(deepest)} ft.` : ''}` : app.index ? riverOnly(f) ? 'A rivers-only filter is on, so no lakes are shown. Remove it to see lakes.' : 'No lakes match. Try another name or reset the filters.' : 'Loading lakes…'}</p>
        <WaterList items={m.lakes} label="Lakes" />
      {:else}
        <details class="more" open={!!(f.allRivers || f.book || f.regs || f.dam)}><summary>More river filters<Icon name="down" /></summary>
          <Switch label="Include rivers with no fishing information" on={f.allRivers} set={v => f.allRivers = v} />
          {#if hasBook}<Switch label="Has fishing-guide notes (book)" on={f.book} set={v => f.book = v} />{/if}
          <Switch label="Has special regulations" on={f.regs} set={v => f.regs = v} />
          <Switch label="Has a dam" on={f.dam} set={v => f.dam = v} />
        </details>
        <p class="note">{m.rivers.length ? `${plural(m.rivers.length, 'river or brook', 'rivers and brooks')}, ${fmt(Math.round(m.rivers.reduce((n, r) => n + (r.size ?? 0), 0)))} mapped miles.` : app.index ? lakeOnly(f) ? 'A lakes-only filter is on, so no rivers are shown. Remove it to see rivers.' : 'No rivers match. Try another name or reset the filters.' : 'Loading rivers…'}</p>
        <WaterList items={m.rivers} label="Rivers" />
      {/if}
    {:else if section === 'species'}
      <div class="group">
        <div class="seg"><button aria-pressed={!f.all} onclick={() => f.all = false}>Any selected</button><button aria-pressed={f.all} onclick={() => f.all = true}>All selected</button></div>
        <div class="colhead"><span>Fish</span><span>Lakes</span><span>Rivers</span></div>
        {#each fish as i (i)}{@render species(i)}{/each}
        <details class="more" open={rest.some(i => f.species.includes(i))}><summary>More fish<Icon name="down" /></summary>{#each rest as i (i)}{@render species(i)}{/each}</details>
      </div>
      <div class="group"><h3>Fisheries</h3>
        <Switch label="Selected fish are a principal fishery" disabled={!f.species.length} on={f.principal} set={v => f.principal = v} />
        <Switch label="Native brook trout water" on={f.heritage} set={v => f.heritage = v} />
        {@render pick('Stocked', f.stocked, n => f.stocked = n, [[0, 'Any'], ...NUMBER_OPTIONS.stocked])}
        <p class="note" style="margin-top:8px">Principal fishery and native brook trout are recorded for lakes only.</p>
      </div>
    {:else if section === 'access'}
      <div class="group"><h3>Show only waters with</h3>
        <Switch label="Public launch or access point" on={f.launch} set={v => f.launch = v} />
        <Switch label="A dam (rivers only)" on={f.dam} set={v => f.dam = v} />
      </div>
      <div class="group"><h3>Mark on the map</h3>{@render markSwitches()}
        <p class="note">{hasBook ? 'River sections appear from zoom 9, dams from 10' : 'Dams appear from zoom 10'} and launches from 11. Zoom in, or select a water to see its own.</p></div>
      <div class="group"><p class="note">Launches come from state datasets. A water without one may still have private, town or unimproved access.</p></div>
    {:else}
      <div class="group"><h3>Background</h3><div class="seg seg--wrap" style="margin-top:10px">
        {#each Object.entries(BASES) as [id, name]}<button aria-pressed={app.base === id} onclick={() => app.base = id as BaseId}>{name}</button>{/each}</div></div>
      <div class="group"><h3>Lakes by fishery</h3>
        {#each Object.entries(CATEGORIES) as [k, c]}<Switch label={c.many} color={c.color} count={counts.cat[k as Category]} on={!f.off.includes(k as Kind)} set={v => setOff(k as Kind, v)} />{/each}</div>
      <div class="group"><h3>Rivers, labels and sites</h3>
        <Switch label="Rivers and streams" color="var(--river)" mark="sw--line" on={!f.off.includes('rivers')} set={v => setOff('rivers', v)} />
        <Switch label="Lake and river names" on={app.marks.labels} set={v => app.marks.labels = v} />{@render markSwitches()}
        <p class="note" style="margin-top:8px">River lines get thicker with size.</p></div>
      <div class="group"><Legal /></div>
    {/if}
  </div>
  <div class="panel__foot"><button class="btn" disabled={!(section === 'explore' ? m[app.list].length : m.lakes.length + m.rivers.length)} onclick={() => app.zoomToMatches()}>Zoom to matches</button></div>
</section>
