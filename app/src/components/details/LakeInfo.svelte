<script lang="ts">
  import { app } from '../../lib/app.svelte';
  import { AS_OF, CATEGORIES, colorOf, fmt, fmtAcres, midas, type Lake, type LakeDetail } from '../../lib/data';
  import Ext from '../ui/Ext.svelte';
  import Group from '../ui/Group.svelte';
  import Icon from '../ui/Icon.svelte';
  import Regs from './Regs.svelte';
  import Shape from './Shape.svelte';
  import SiteRow from './SiteRow.svelte';
  import Stats from '../ui/Stats.svelte';
  import Stocking from './Stocking.svelte';
  import Tokens from '../ui/Tokens.svelte';
  import Warning from '../ui/Warning.svelte';

  let { w, d }: { w: Lake; d: LakeDetail } = $props();
  const num = (n: number | null, unit: string) => n == null ? 'n/a' : `${fmt(n)} ${unit}`;
  const present = $derived(d.species.filter(([, s]) => !s.startsWith('Extirpated')));
  const names = (principal: boolean) => present.filter(([, s]) => (s === 'Principal Fishery') === principal).map(([n]) => n);
  const gone = $derived(d.extirpated ? d.extirpated.split(/, (?=[A-Z])/) : d.species.filter(([, s]) => s.startsWith('Extirpated')).map(([n]) => n));
  const main = $derived(names(true).length ? names(true) : d.principal), others = $derived(names(false));
  const launches = $derived([...new Set(d.launches)]);
  const closed = $derived(/^[^(]*\. Closed to all fishing\./.test(d.regs));
  const find = $derived(encodeURIComponent(`site:maine.gov/ifw ${w.name} ${w.cty.join(' ')} lake survey map PDF`));
</script>

{#if app.tab === 0}
  {#if w.aka?.length}<p class="sub alias">Also known as {w.aka.join(', ')}</p>{/if}
  {#if closed}<Warning title="Closed to all fishing"><p>The 2026 law book lists {w.name} as closed to all fishing.</p></Warning>{/if}
  {#if d.invStatus === 'Infested'}<Warning title="Infested with invasive plants{d.invPresent ? ': ' + d.invPresent : ''}"><p>Clean, drain and dry your boat and gear before you leave.</p></Warning>{/if}
  {#if d.outline}<Shape o={d.outline} name={w.name} color={colorOf(w)} />{/if}
  <Stats items={[['Surface area', d.acres == null ? null : fmtAcres(d.acres) + ' ac'], ['Max depth', num(d.max, 'ft')], ['Mean depth', num(d.mean, 'ft')], ['Elevation', num(d.elev, 'ft')]]} />
  <div class="detailgrid">
    <div><Group title="Principal game fish"><Tokens list={main} empty="No principal fishery is named in the MDIFW data." /></Group>
      {#if d.heritage}<p class="heritage"><Icon name="Fish" />Heritage water · {d.heritage}</p>{/if}</div>
    <div><Group title="Depth profile">{#if d.max}<div class="profile"><svg viewBox="0 0 340 65" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5L12 10 23 13 45 17 65 28 87 33 104 34 138 49 163 55 200 60 215 56 236 42 248 41 273 28 292 26 302 20 330 14 340 5Z" fill="#8cbfd2" /><path d="M0 5H340" stroke="#2b6f8f" stroke-width="2" /><path d="M200 5V60" stroke="#1b5772" stroke-dasharray="4 3" /></svg><b>{num(d.max, 'ft')}</b></div><p class="sub">Schematic only. Do not use for navigation.</p>{:else}<p>Depth not assessed</p>{/if}</Group></div>
  </div>
  <Group title="Fishery"><p>{d.fishery || CATEGORIES[w.cat].name} (inferred)</p>
    <details><summary>Other reported fish ({others.length})</summary><Tokens list={others} empty="No other survey records" /></details>
    <details><summary>Fish no longer reported ({gone.length})</summary><Tokens list={gone} empty="None listed in the survey" /></details></Group>
  <Group title="Water quality"><Stats items={[['pH', d.ph], ['Color', d.color == null ? null : d.color + ' SPU'], ['Alkalinity', d.alk == null ? null : d.alk + ' mg/L'], ['Conductivity', d.cond == null ? null : d.cond + ' µS']]} />
    <p class="sub" style="margin-top:10px">{d.wq === 'Not assessed' ? 'Clarity and nutrients not assessed: no monitoring data was matched, not that the water is poor.' : 'Clarity and nutrients: ' + d.wq}</p></Group>
  <Group title="Invasive plants"><p>{d.invStatus ?? 'Current status unknown.'}{d.invPresent ? ': ' + d.invPresent : ''}</p><p class="sub">2024 vulnerability score · {d.ais ?? 'Not assessed'}</p></Group>
  <Group title="Records" rows={[['Water body type', d.type], ['MIDAS number', midas(w.id)]]} />
  {#if d.pdf}<Ext cls="outline" href={d.pdf}>State survey map (PDF)</Ext>{:else}<Ext cls="outline" href="https://www.google.com/search?q={find}">Find the state survey map</Ext>{/if}
  <p class="sub last">Public state data as of {AS_OF}. Shorelines and area are approximate. Check current conditions and official rules before fishing.</p>
{:else if app.tab === 1}<Regs codes={d.regCodes} text={d.regs} />
{:else if app.tab === 2}<Stocking {d} />
{:else}
  <div class="actions quickbase"><button class="outline" aria-pressed={app.base === 'satellite'} onclick={() => app.base = app.base === 'satellite' ? 'field' : 'satellite'}><Icon name="Globe" />Satellite</button><button class="outline" aria-pressed={app.base === 'topo'} onclick={() => app.base = app.base === 'topo' ? 'field' : 'topo'}><Icon name="Mountain" />Topo</button></div>
  <Group title="Public access ({d.sites.length})">
    {#each d.sites as s}<SiteRow ll={s.ll} title={s.town || s.kind} kind={s.town ? s.kind : ''} info={s.info} directions />
    {:else}<p>{w.launch ? 'Public access is listed for this water, without a mapped point.' : 'No public launch matched this water. Private, town or unimproved access may still exist.'}</p>{/each}</Group>
  {#if launches.length}<Group title="Ramp dimensions and facilities"><ul>{#each launches as l}<li>{l}</li>{/each}</ul></Group>{/if}
  <p class="sub">Check site conditions, parking limits and access rights locally.</p>
{/if}
