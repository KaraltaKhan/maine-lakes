<script lang="ts">
  import { app, type BaseId } from '../lib/app.svelte';
  import { CATEGORIES, fmt, plural, type Category } from '../lib/data';
  import type { Kind } from '../lib/filters';
  import { BASES } from '../lib/style';
  import Icon from './Icon.svelte';
  import Switch from './Switch.svelte';
  import WaterList from './WaterList.svelte';

  const TITLES = { explore: 'Explore', species: 'Species', access: 'Access', layers: 'Layers' };
  const FISH = ['Landlocked salmon', 'Brook trout', 'Lake trout', 'Brown trout', 'Rainbow trout', 'Splake', 'Arctic charr', 'Lake whitefish', 'Cusk',
    'Smallmouth bass', 'Largemouth bass', 'Chain pickerel', 'Northern pike', 'White perch', 'Yellow perch', 'Black crappie', 'Muskellunge'];
  const f = $derived(app.filters), m = $derived(app.matches);

  const counts = $derived.by(() => {
    const lakes: number[] = [], rivers: number[] = [];
    app.index?.lakes.forEach(l => l.sp.forEach(i => { lakes[i] = (lakes[i] ?? 0) + 1; }));
    app.index?.rivers.forEach(r => r.sp.forEach(i => { rivers[i] = (rivers[i] ?? 0) + 1; }));
    return { lakes, rivers };
  });
  /* the main game fish, then anything else reported in several rivers */
  const fish = $derived.by(() => {
    const names = app.index?.species ?? [];
    const main = FISH.map(n => names.indexOf(n)).filter(i => i >= 0);
    const extra = names.map((_, i) => i).filter(i => (counts.rivers[i] ?? 0) >= 3 && !main.includes(i) && !/^atlantic/i.test(names[i]));
    return [...main, ...extra.sort((a, b) => counts.rivers[b] - counts.rivers[a])];
  });
  const catCount = $derived.by(() => {
    const c: Record<Category, number> = { cold: 0, warm: 0, mixed: 0, none: 0 };
    app.index?.lakes.forEach(l => c[l.cat]++);
    return c;
  });
  const setOff = (k: Kind, show: boolean) => { f.off = show ? f.off.filter(x => x !== k) : [...f.off, k]; };
  function close() { const s = app.section; app.section = null; document.querySelector<HTMLElement>(`.tile--${s}`)?.focus(); }
</script>

{#snippet pick(label: string, value: number, set: (n: number) => void, options: [number, string][])}
  <label class="pick"><span>{label}</span>
    <select {value} onchange={e => set(+e.currentTarget.value)}>{#each options as [v, t]}<option value={v}>{t}</option>{/each}</select>
  </label>
{/snippet}
{#snippet markSwitches()}
  <Switch label="Boat launches" on={app.marks.sites} set={v => app.marks.sites = v} color="var(--navy)" mark="sw--ring" />
  <Switch label="River sections (book)" on={app.marks.sections} set={v => app.marks.sections = v} color="var(--forest)" mark="sw--ring" />
  <Switch label="Dams" on={app.marks.dams} set={v => app.marks.dams = v} color="var(--brick)" mark="sw--ring" />
{/snippet}

<section class="panel" id="panel" aria-labelledby="panelTitle">
  <div class="panel__head"><h2 id="panelTitle">{TITLES[app.section!]}</h2><button class="btn btn--icon" aria-label="Close panel" onclick={close}><Icon name="x" /></button></div>
  {#if app.active.length}
    <div class="tokens">{#each app.active as t (t.label)}<button class="token" aria-label="Remove filter: {t.label}" onclick={t.off}>{t.label}<Icon name="x" /></button>{/each}</div>
  {/if}
  <div class={['panel__body', app.section === 'explore' && 'is-explore']}>
    {#if app.section === 'explore'}
      <div class="seg" style="flex:none">
        <button aria-pressed={app.list === 'lakes'} onclick={() => app.list = 'lakes'}>Lakes <small>{fmt(m.lakes.length)}</small></button>
        <button aria-pressed={app.list === 'rivers'} onclick={() => app.list = 'rivers'}>Rivers <small>{fmt(m.rivers.length)}</small></button>
      </div>
      {#if app.list === 'lakes'}
        <details class="more"><summary>More lake filters<Icon name="down" /></summary>
          {@render pick('Size', f.minAcres, n => f.minAcres = n, [[0, 'Any'], [50, '50+ acres'], [100, '100+ acres'], [500, '500+ acres'], [1000, '1,000+ acres'], [5000, '5,000+ acres']])}
          {@render pick('Max depth', f.minDepth, n => f.minDepth = n, [[0, 'Any'], [20, '20+ ft'], [50, '50+ ft'], [100, '100+ ft'], [150, '150+ ft']])}
          <Switch label="No invasive plants" on={f.clean} set={v => f.clean = v} />
          <Switch label="Crystal-clear water" on={f.clear} set={v => f.clear = v} />
        </details>
        <p class="note">{m.lakes.length ? `${fmt(Math.round(m.lakes.reduce((n, l) => n + (l.size ?? 0), 0)))} acres. Deepest: ${fmt(m.lakes.reduce((n, l) => Math.max(n, l.depth ?? 0), 0))} ft.` : app.index ? 'No lakes match. Try another name or reset the filters.' : 'Loading lakes…'}</p>
        <WaterList items={m.lakes} label="Lakes" />
      {:else}
        <details class="more"><summary>More river filters<Icon name="down" /></summary>
          <Switch label="Include rivers with no fishing information" on={f.allRivers} set={v => f.allRivers = v} />
          <Switch label="Has fishing-guide notes (book)" on={f.book} set={v => f.book = v} />
          <Switch label="Has special regulations" on={f.regs} set={v => f.regs = v} />
        </details>
        <p class="note">{m.rivers.length ? `${plural(m.rivers.length, 'river or brook', 'rivers and brooks')}, ${fmt(Math.round(m.rivers.reduce((n, r) => n + (r.size ?? 0), 0)))} mapped miles.` : app.index ? 'No rivers match. Try another name or reset the filters.' : 'Loading rivers…'}</p>
        <WaterList items={m.rivers} label="Rivers" />
      {/if}
    {:else if app.section === 'species'}
      <div class="group">
        <div class="seg"><button aria-pressed={!f.all} onclick={() => f.all = false}>Any selected</button><button aria-pressed={f.all} onclick={() => f.all = true}>All selected</button></div>
        <div class="colhead"><span>Fish</span><span>Lakes</span><span>Rivers</span></div>
        {#each fish as i (i)}
          <button class="opt" aria-pressed={f.species.includes(i)} onclick={() => app.toggleSpecies(i)}>
            <span class="opt__mark"></span><span>{app.index!.species[i]}</span>
            <span class="opt__n">{fmt(counts.lakes[i] ?? 0)}<span class="sr"> lakes</span></span><span class="opt__n">{fmt(counts.rivers[i] ?? 0)}<span class="sr"> rivers</span></span>
          </button>
        {/each}
      </div>
      <div class="group"><h3>Fisheries</h3>
        <Switch label="Selected fish are a principal fishery" on={f.principal} set={v => f.principal = v} />
        <Switch label="Native brook trout water" on={f.heritage} set={v => f.heritage = v} />
        {@render pick('Stocked', f.stocked, n => f.stocked = n, [[0, 'Any'], [2025, 'Since 2025'], [2022, 'Since 2022'], [2010, 'Ever (2010+)']])}
        <p class="note" style="margin-top:8px">Principal fishery and native brook trout are recorded for lakes only.</p>
      </div>
    {:else if app.section === 'access'}
      <div class="group"><h3>Show only waters with</h3>
        <Switch label="Public launch or access point" on={f.launch} set={v => f.launch = v} />
        <Switch label="A dam (rivers only)" on={f.dam} set={v => f.dam = v} />
      </div>
      <div class="group"><h3>Mark on the map</h3>{@render markSwitches()}
        <p class="note">River sections appear from zoom 9, dams from 10 and launches from 11. Zoom in, or select a water to see its own.</p></div>
      <div class="group"><p class="note">Launches come from state datasets. A water without one may still have private, town or unimproved access.</p></div>
    {:else}
      <div class="group"><h3>Basemap</h3><div class="seg seg--wrap" style="margin-top:10px">
        {#each Object.entries(BASES) as [id, name]}<button aria-pressed={app.base === id} onclick={() => app.base = id as BaseId}>{name}</button>{/each}</div></div>
      <div class="group"><h3>Lakes by fishery</h3>
        {#each Object.entries(CATEGORIES) as [k, c]}<Switch label={c.many} color={c.color} count={catCount[k as Category]} on={!f.off.includes(k as Kind)} set={v => setOff(k as Kind, v)} />{/each}</div>
      <div class="group"><h3>Rivers, labels and sites</h3>
        <Switch label="Rivers and streams" color="var(--river)" mark="sw--line" on={!f.off.includes('rivers')} set={v => setOff('rivers', v)} />
        <Switch label="Lake and river names" on={app.marks.labels} set={v => app.marks.labels = v} />{@render markSwitches()}
        <p class="note" style="margin-top:8px">River lines get thicker with size.</p></div>
    {/if}
  </div>
  <div class="panel__foot"><button class="btn" disabled={!(app.section === 'explore' ? m[app.list].length : m.lakes.length + m.rivers.length)} onclick={() => app.zoomToMatches()}>Zoom to matches</button></div>
</section>
