<script lang="ts">
  import { fmt, type River, type RiverDetail } from '../lib/data';
  import type { Tab } from './Drawer.svelte';
  import Regs from './Regs.svelte';
  import Sec from './Sec.svelte';
  import SiteRow from './SiteRow.svelte';
  import Stocking from './Stocking.svelte';

  let { w, d, tab }: { w: River; d: RiverDetail; tab: Tab } = $props();
  const PROTECTED = 'Historic / protected';
  const fish = $derived(d.species ?? []);
  const names = (test: (s: string) => boolean) => fish.filter(x => test(x[1])).map(x => x[0]).join(', ');
  const kept = $derived(names(s => s === PROTECTED));
  const dash = (v: string | number | undefined, unit = '') => v == null || v === '' ? 'n/a' : (typeof v === 'number' ? fmt(v) : v) + unit;
</script>

{#if tab === 'overview'}
  <div class="cols">
    {#if w.tier}
      <Sec title="River facts" rows={[['Length', dash(w.size, ' mi')], ['Stream order', dash(d.order)], ['Drainage', dash(d.drain, ' sq mi')], ['Water class', dash(d.wq?.split(' - ')[0])], ['Wild brook trout priority', d.bkt === 'Maintain barrier (do not connect)' ? 'Keep barrier' : dash(d.bkt)]]}>
        <p class="note">Length is measured from simplified state lines, so it runs slightly short. Water class is the legal goal, not a measured result.</p></Sec>
      <Sec title="Fish" rows={[['Reported', names(s => s !== 'Stocked' && s !== PROTECTED)], ['Stocked', names(s => s === 'Stocked')]]} text={fish.some(x => x[1] !== PROTECTED) ? '' : 'No species list available.'} />
      {#if kept}<Sec title="Protected or historic" text="{kept}. Sea-run Atlantic salmon may not be fished for or possessed in Maine. Release any caught at once." />{/if}
      {#if d.season || d.notes || d.book}
        <Sec title="Fishing guide (DeLorme book)" rows={[['Best season', d.season], ['Book reference', d.book], ['Atlas map / grid', d.atlas]]}>
          {#if d.notes}<p>{d.notes}</p>{/if}
          <p class="warn">The book is old. Dams have been removed and Atlantic salmon fishing has closed since it was printed. Seasons, access roads and landowner permission may have changed.</p></Sec>
      {/if}
      <Sec title="Water quality class" rows={[['Class (by length)', d.wq], ['Class mileage', d.wqMiles]]} />
      <Sec title="Habitat" rows={[['Atlantic salmon watershed', d.salmonShed], ['Surveyed salmon habitat', d.salmonHab], ['Rainbow smelt habitat', d.smelt]]} />
      <Sec title="Towns crossed" text={d.towns} />
    {:else}
      <Sec title="River facts" rows={[['Length', dash(w.size, ' mi')], ['Stream order', dash(d.order)]]} />
      <div class="sec"><p>This is a named water on the state map. No fish, stocking or regulation information has been compiled for it yet.</p></div>
    {/if}
    <div class="sec links"><h3>Resources</h3><a target="_blank" rel="noopener" href="https://www.google.com/search?q={encodeURIComponent(w.name + ' Maine')}+fishing">Fishing info (search)</a></div>
    <div class="sec"><p class="warn">Public state data and a printed fishing guide, compiled 2026-12-25. A blank regulation does not mean a stream is open or unrestricted. Check current MDIFW laws before fishing.</p></div>
  </div>
{:else if tab === 'regulations'}<Regs codes={d.regCodes ?? []} text={d.regs ?? ''} river />
{:else if tab === 'stocking'}
  {#if w.tier}<Stocking {d} />{:else}<p>No stocking information has been compiled for this water yet.</p>{/if}
{:else}
  <div class="cols">
    <Sec title="Public access">
      {#each d.sites ?? [] as s}<SiteRow ll={s.ll} parts={[s.kind, s.town, s.info]} directions />
      {:else}<p>No public access point in the state datasets. Private, town or unimproved access may still exist.</p>{/each}
    </Sec>
    {#if d.sections?.length}<Sec title="Book river sections">
      {#each d.sections as s}<SiteRow ll={s.ll} parts={[s.name, s.species, s.season]} />{#if s.changed}<p class="warn">{s.changed}</p>{/if}{/each}
      <p class="note">Section points are estimated on the river line, not surveyed fishing spots.</p></Sec>{/if}
    {#if d.dams?.length}<Sec title="Dams on this river">
      {#each d.dams as s}<SiteRow ll={s.ll} parts={[s.name, s.town, s.fishway && 'fishway: ' + s.fishway, s.breach && 'breach: ' + s.breach]} />{/each}
      <p class="note">The dam survey can include dams that have since been removed.</p></Sec>{/if}
  </div>
{/if}
