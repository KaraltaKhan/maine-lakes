<script lang="ts">
  import { app } from '../../lib/app.svelte';
  import { AS_OF, colorOf, fmt, type River, type RiverDetail } from '../../lib/data';
  import Group from '../ui/Group.svelte';
  import Regs from './Regs.svelte';
  import Shape from './Shape.svelte';
  import SiteRow from './SiteRow.svelte';
  import Stats from '../ui/Stats.svelte';
  import Stocking from './Stocking.svelte';
  import Tokens from '../ui/Tokens.svelte';
  import Warning from '../ui/Warning.svelte';

  let { w, d }: { w: River; d: RiverDetail } = $props();
  const PROTECTED = 'Historic / protected';
  const fish = $derived(d.species ?? []);
  const names = (test: (s: string) => boolean) => fish.filter(x => test(x[1])).map(x => x[0]);
  const kept = $derived(names(s => s === PROTECTED)), stocked = $derived(names(s => s === 'Stocked')), reported = $derived(names(s => s !== 'Stocked' && s !== PROTECTED));
  const towns = $derived(d.towns ? d.towns.split(/, /) : []);
  const fromBook = (list: string[]) => fish.some(x => list.includes(x[0]) && /DeLorme book/.test(x[2] ?? ''));
  const sectionMeta = (s: NonNullable<RiverDetail['sections']>[number]) =>
    [s.access && 'Access: ' + s.access, s.size && 'Size: ' + s.size, s.wading && 'Wading: ' + s.wading, s.boat && 'Boat: ' + s.boat, s.page && 'Book p. ' + s.page, s.maps && 'Atlas maps ' + s.maps].filter(Boolean).join('. ');
</script>

{#if app.tab === 0}
  {#if d.outline}<Shape o={d.outline} line name={w.name} color={colorOf(w)} />{/if}
  <Stats items={[['Length', w.size == null ? null : w.size + ' mi'], ['Water class', d.wq?.split(' - ')[0]], ['Towns', towns.length || null], ['Dams', d.dams?.length ?? null]]} />
  <div style="margin-top:20px">
    {#snippet oldGuide(list: string[])}{#if fromBook(list)}<p class="sub">Some of these fish come from an old printed guide (DeLorme), not a current survey. They may no longer be here.</p>{/if}{/snippet}
    {#if reported.length || !(stocked.length || kept.length)}<Group title="Fish reported"><Tokens list={reported} empty={w.tier ? 'No species list available.' : 'No fishing information yet.'} />{@render oldGuide(reported)}</Group>{/if}
    {#if stocked.length}<Group title="Fish stocked"><Tokens list={stocked} />{@render oldGuide(stocked)}<p class="sub">Historical releases do not establish current abundance or fishing rights.</p></Group>{/if}
    {#if kept.length}<Warning title="Protected or historic: {kept.join(', ')}"><p>Sea-run Atlantic salmon may not be fished for or possessed in Maine. Release any caught at once.</p></Warning>{/if}
    {#if d.season || d.notes || d.book}<Group title="Fishing guide (DeLorme book)" rows={[['Best season', d.season], ['Book reference', d.book], ['Atlas map / grid', d.atlas]]}>
      {#if d.notes}<p>{d.notes}</p>{/if}<p class="sub">The book is old. Dams have been removed and Atlantic salmon fishing has closed since it was printed. Seasons, access roads and landowner permission may have changed.</p></Group>{/if}
    <Group title="Towns along the river"><Tokens list={towns} /></Group>
    <Group title="Habitat"><Stats items={[['Stream order', d.order], ['Drainage', d.drain == null ? null : fmt(d.drain) + ' sq mi'], ['Brook trout priority', d.bkt === 'Maintain barrier (do not connect)' ? 'Keep barrier' : d.bkt ?? 'Not assessed']]} /></Group>
    <Group title="Records" rows={[['Class (by length)', d.wq], ['Class mileage', d.wqMiles], ['Atlantic salmon watershed', d.salmonShed], ['Surveyed salmon habitat', d.salmonHab], ['Rainbow smelt habitat', d.smelt], ['State id', w.id]]}>
      {#if d.wq}<p class="sub" style="margin-top:8px">Water class is the legal goal, not a measured result.</p>{/if}</Group>
  </div>
  <p class="sub last">Public state data compiled {AS_OF}. Distances follow simplified river lines, so they run slightly short.</p>
{:else if app.tab === 1}<Regs codes={d.regCodes ?? []} text={d.regs ?? ''} page={d.page} note={d.note} see={d.see} river />
{:else if app.tab === 2}<Stocking {d} />
{:else}
  <Group title="Mapped access points ({d.sites?.length ?? 0})">{#each d.sites ?? [] as s}<SiteRow ll={s.ll} title={s.town || s.kind} kind={s.town ? s.kind : ''} info={s.info} directions />
    {:else}<p>No mapped access point is listed in the state data. Private, town or unimproved access may still exist.</p>{/each}</Group>
  {#if d.sections?.length}<Group title="Book river sections">
    {#each d.sections as s}<SiteRow point="section" ll={s.ll} title={s.name} kind={s.season} info={[s.species, s.notes, sectionMeta(s), s.changed].filter(Boolean).join('. ')} />{/each}
    <p class="sub">These notes come from an old printed guide. Points are estimated on the river line.</p></Group>{/if}
  <Group title="Dams">{#each d.dams ?? [] as s}<SiteRow point="dam" ll={s.ll} title={s.name} kind={s.town} info={[s.fishway && 'Fishway: ' + s.fishway, s.breach && 'Breach: ' + s.breach].filter(Boolean).join('. ')} />
    {:else}<p>None listed</p>{/each}{#if d.dams?.length}<p class="sub">The dam survey can include dams that have since been removed.</p>{/if}</Group>
  <p class="sub">Check site conditions, parking limits and access rights locally.</p>
{/if}
