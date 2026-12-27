<script lang="ts">
  import { app, type BaseId } from '../lib/app.svelte';
  import { fmt, type Lake, type LakeDetail } from '../lib/data';
  import type { Tab } from './Drawer.svelte';
  import Regs from './Regs.svelte';
  import Sec from './Sec.svelte';
  import SiteRow from './SiteRow.svelte';
  import Stocking from './Stocking.svelte';

  let { w, d, tab }: { w: Lake; d: LakeDetail; tab: Tab } = $props();
  const num = (n: number | null, unit: string) => n == null ? 'n/a' : `${fmt(n)} ${unit}`;
  const present = $derived(d.species.filter(([, s]) => !s.startsWith('Extirpated')));
  const names = (principal: boolean) => present.filter(([, s]) => (s === 'Principal Fishery') === principal).map(([n]) => n);
  const gone = $derived(d.species.filter(([, s]) => s.startsWith('Extirpated')).map(([n]) => n));
  const find = $derived(encodeURIComponent(w.name + ' Maine'));
  /* schematic cross-section scaled to the depths, not real bathymetry */
  const mid = $derived(d.max ? 8 + 54 * ((d.mean || d.max * 0.35) / d.max) : 0);
  const profile = $derived([[0, 8], [40, 8 + (mid - 8) * 0.4], [110, mid], [180, 62], [250, Math.min(62, mid + 3)], [320, 8 + (mid - 8) * 0.5], [360, 8]].map(p => p.join(',')).join(' L'));
</script>

{#if tab === 'overview'}
  <div class="cols">
    <Sec title="Size and depth" rows={[['Surface area', d.acres == null ? 'n/a' : (d.acres < 10 ? +d.acres.toFixed(2) : fmt(Math.round(d.acres))) + ' acres'], ['Maximum depth', num(d.max, 'ft')], ['Mean depth', num(d.mean, 'ft')], ['Elevation', num(d.elev, 'ft')], ['Type', d.type]]} />
    <Sec title="Principal fisheries" text={(names(true).length ? names(true) : d.principal).join(', ') || 'None designated in the MDIFW data.'} />
    <Sec title="Other fish present" text={names(false).join(', ') || (present.length ? '' : 'No species list available.')} />
    <Sec title="Fishery details" rows={[['Fish species', present.length || 'n/a'], ['Type (inferred)', d.fishery], ['Heritage fish', d.heritage], ['No longer present', d.extirpated || gone.join(', ')]]} />
    {#if d.max}<Sec title="Depth profile">
      <div class="depth"><svg viewBox="0 0 360 70" preserveAspectRatio="none" aria-hidden="true"><path d="M{profile} L360,70 L0,70 Z" fill="#15394D" /><line x1="0" x2="360" y1={mid} y2={mid} stroke="#E0B63F" stroke-dasharray="4 4" vector-effect="non-scaling-stroke" /></svg></div>
      <p class="note">The dashed line marks {d.mean ? 'the mean depth' : 'a typical depth'}. Schematic only, not real bathymetry. Depths come from DEP sounding points; mean depth is calculated from them.</p>
    </Sec>{/if}
    <Sec title="Water quality" rows={[['Clarity and nutrients', d.wq], ['pH', d.ph], ['Water color (SPU)', d.color], ['Alkalinity (mg/L)', d.alk], ['Conductivity (µS/cm)', d.cond]]}>
      {#if d.wq === 'Not assessed'}<p class="note">Not assessed means no monitoring data was matched, not that the water is poor.</p>{/if}
    </Sec>
    <Sec title="Invasive species" rows={[['Status', d.invStatus ?? 'Unknown', d.invStatus === 'Infested'], ['Present', d.invPresent], ['Vulnerability score (2024)', d.ais]]} />
    <div class="sec links"><h3>Resources</h3>
      {#if d.pdf}<a target="_blank" rel="noopener" href={d.pdf}>MDIFW survey map with depth contours (PDF)</a>
      {:else}<a target="_blank" rel="noopener" href="https://www.google.com/search?q={find}+MDIFW+lake+survey+map+pdf">Find MDIFW survey map (search)</a>{/if}</div>
    <div class="sec"><p class="warn">Public state data as of 2026-12-25. Check the official MDIFW survey map and current fishing laws before relying on it.</p></div>
  </div>
{:else if tab === 'regulations'}<Regs codes={d.regCodes} text={d.regs} />
{:else if tab === 'stocking'}<Stocking {d} />
{:else}
  <div class="cols">
    <Sec title="Public access" rows={[['Public access listed', w.launch ? 'Yes' : d.access]]}>
      {#each d.sites as s}<SiteRow ll={s.ll} parts={[s.kind, s.town, s.info]} directions />{/each}
      {#if !w.launch}<p class="note">No site in the state datasets. Private, town or unimproved access may still exist.</p>{/if}
    </Sec>
    {#if d.launches.length}<Sec title="Launch details"><ul>{#each d.launches as l}<li>{l}</li>{/each}</ul></Sec>{/if}
    <Sec title="Scout the shoreline"><div class="seg" style="margin-top:8px">{#each [['satellite', 'Satellite'], ['topo', 'Topo']] as [id, name]}<button aria-pressed={app.base === id} onclick={() => app.base = id as BaseId}>{name}</button>{/each}</div></Sec>
    <div class="sec links"><h3>Resources</h3><a target="_blank" rel="noopener" href="https://www.google.com/search?q={find}+boat+launch+public+access">Public access and launch info (search)</a></div>
  </div>
{/if}
