<script lang="ts">
  import { app, type BaseId } from '../lib/app.svelte';
  import { AS_OF, fmt, midas, RULES_YEAR, STOCKING_FROM, type Lake, type LakeDetail } from '../lib/data';
  import Depth from './Depth.svelte';
  import Regs from './Regs.svelte';
  import Sec from './Sec.svelte';
  import SiteRow from './SiteRow.svelte';
  import Stocking from './Stocking.svelte';

  let { w, d }: { w: Lake; d: LakeDetail } = $props();
  const num = (n: number | null, unit: string) => n == null ? 'n/a' : `${fmt(n)} ${unit}`;
  const present = $derived(d.species.filter(([, s]) => !s.startsWith('Extirpated')));
  const names = (principal: boolean) => present.filter(([, s]) => (s === 'Principal Fishery') === principal).map(([n]) => n);
  const gone = $derived(d.species.filter(([, s]) => s.startsWith('Extirpated')).map(([n]) => n));
  const find = $derived(encodeURIComponent(w.name + ' Maine'));
  const main = $derived(names(true).length ? names(true) : d.principal);
  const others = $derived(names(false).join(', '));
  const launches = $derived([...new Set(d.launches)]);
</script>

{#if d.invStatus === 'Infested'}<p class="warn warn--red"><b>Infested with invasive plants{d.invPresent ? ': ' + d.invPresent : ''}.</b></p>{/if}
<div class="part" id="part-fish">
  <h3>Fish</h3>
  {#if main.length}<p class="big">{main.join(', ')}</p>{/if}
  <p class={{ note: main.length }}>{main.length ? 'Principal fisheries.' : 'No principal fishery is named in the MDIFW data.'}</p>
  {#if others}<Sec title="Also present" text={others} />{:else if !present.length}<p>No species list available.</p>{/if}
  <Sec title="Fishery details" rows={[['Fish species', present.length || null], ['Type (inferred)', d.fishery], ['Heritage fish', d.heritage], ['No longer present', d.extirpated || gone.join(', ')]]} />
</div>
<div class="part" id="part-access">
  <h3>Access</h3>
  <p>{w.launch ? 'Public access is listed for this water.' : 'No public access is listed in the state data. Private, town or unimproved access may still exist.'}</p>
  {#each d.sites as s}<SiteRow ll={s.ll} parts={[s.kind, s.town, s.info]} directions />{/each}
  {#if launches.length}<Sec title="Ramp dimensions & facilities"><ul>{#each launches as l}<li>{l}</li>{/each}</ul></Sec>{/if}
  <Sec title="Scout the shoreline"><div class="seg" style="margin-top:8px">{#each [['field', 'Plain map'], ['satellite', 'Satellite'], ['topo', 'Topo']] as [id, name]}<button aria-pressed={app.base === id} onclick={() => app.base = id as BaseId}>{name}</button>{/each}</div></Sec>
  <div class="links"><a target="_blank" rel="noopener" href="https://www.google.com/search?q={find}+boat+launch+public+access">Search the web for launch info</a></div>
</div>
<div class="part" id="part-rules"><h3>Rules for {RULES_YEAR}</h3><Regs codes={d.regCodes} text={d.regs} /></div>
<div class="part" id="part-stocking"><h3>Stocking, {STOCKING_FROM}–{RULES_YEAR}</h3><Stocking {d} /></div>
<div class="part" id="part-water">
  <h3>Water</h3>
  {#if d.max}<Depth {w} max={d.max} mean={d.mean} />{/if}
  <Sec title="Size" rows={[['Surface area', d.acres == null ? 'n/a' : (d.acres < 10 ? +d.acres.toFixed(2) : fmt(Math.round(d.acres))) + ' acres'], ['Maximum depth', d.max ? null : 'n/a'], ['Elevation', num(d.elev, 'ft')], ['Type', d.type], ['MIDAS number', midas(w.id)], ['Also listed as', w.aka?.join(', ')]]} />
  <Sec title="Quality" rows={[['Clarity and nutrients', d.wq], ['pH', d.ph], ['Water color (SPU)', d.color], ['Alkalinity (mg/L)', d.alk], ['Conductivity (µS/cm)', d.cond]]}>
    {#if d.wq === 'Not assessed'}<p class="note">Not assessed means no monitoring data was matched, not that the water is poor.</p>{/if}
  </Sec>
  <Sec title="Invasive species" rows={[['Status', d.invStatus ?? 'Unknown', d.invStatus === 'Infested'], ['Present', d.invPresent], ['Vulnerability score (2024)', d.ais]]} />
  <div class="links">
    {#if d.pdf}<a target="_blank" rel="noopener" href={d.pdf}>MDIFW survey map with depth contours (PDF)</a>
    {:else}<a target="_blank" rel="noopener" href="https://www.google.com/search?q={find}+MDIFW+lake+survey+map+pdf">Search the web for the MDIFW survey map</a>{/if}</div>
  {#if d.max}<p class="note">Depths come from DEP sounding points; the average is calculated from them.</p>{/if}
</div>
<p class="warn">Public state data as of {AS_OF}. Check the official MDIFW survey map and current fishing laws before relying on it.</p>
