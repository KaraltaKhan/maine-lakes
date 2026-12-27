<script lang="ts">
  import { AS_OF, fmt, RULES_YEAR, STOCKING_FROM, type River, type RiverDetail } from '../lib/data';
  import Regs from './Regs.svelte';
  import Sec from './Sec.svelte';
  import SiteRow from './SiteRow.svelte';
  import Stocking from './Stocking.svelte';

  let { w, d }: { w: River; d: RiverDetail } = $props();
  const PROTECTED = 'Historic / protected';
  const fish = $derived(d.species ?? []);
  const names = (test: (s: string) => boolean) => fish.filter(x => test(x[1])).map(x => x[0]).join(', ');
  const kept = $derived(names(s => s === PROTECTED));
  const dash = (v: string | number | undefined, unit = '') => v == null || v === '' ? 'n/a' : (typeof v === 'number' ? fmt(v) : v) + unit;
  const reported = $derived(names(s => s !== 'Stocked' && s !== PROTECTED)), stockedFish = $derived(names(s => s === 'Stocked'));
  const fromBook = $derived(fish.some(x => /DeLorme book/.test(x[2] ?? '')));
  const sectionMeta = (s: NonNullable<RiverDetail['sections']>[number]) =>
    [s.access && 'Access: ' + s.access, s.size && 'Size: ' + s.size, s.wading && 'Wading: ' + s.wading, s.boat && 'Boat: ' + s.boat, s.page && 'Book p. ' + s.page, s.maps && 'Atlas maps ' + s.maps].filter(Boolean).join('. ');
</script>

<div class="part" id="part-fish">
  <h3>Fish</h3>
  {#if reported || stockedFish}<p class="big">{reported || stockedFish}</p><p class="note">{reported ? 'Reported here.' : 'Stocked here.'}</p>
  {:else if !kept}<p>{w.tier ? 'No species list available.' : 'This is a named water on the state map. No fish, stocking or regulation information has been compiled for it yet.'}</p>{/if}
  {#if reported && stockedFish}<Sec title="Stocked" text={stockedFish} />{/if}
  {#if kept}<Sec title="Protected or historic" text="{kept}. Sea-run Atlantic salmon may not be fished for or possessed in Maine. Release any caught at once." />{/if}
  {#if fromBook}<p class="warn">Some of these fish come from an old printed guide (DeLorme), not a current survey. They may no longer be here.</p>{/if}
  {#if d.season || d.notes || d.book}
    <Sec title="Fishing guide (DeLorme book)" rows={[['Best season', d.season], ['Book reference', d.book], ['Atlas map / grid', d.atlas]]}>
      {#if d.notes}<p>{d.notes}</p>{/if}
      <p class="warn">The book is old. Dams have been removed and Atlantic salmon fishing has closed since it was printed. Seasons, access roads and landowner permission may have changed.</p></Sec>
  {/if}
</div>
<div class="part" id="part-access">
  <h3>Access</h3>
  {#each d.sites ?? [] as s}<SiteRow ll={s.ll} parts={[s.kind, s.town, s.info]} directions />
  {:else}<p>No public access point is listed in the state data. Private, town or unimproved access may still exist.</p>{/each}
  {#if d.sections?.length}<Sec title="Book river sections">
    {#each d.sections as s}
      <div class="site-group"><SiteRow ll={s.ll} parts={[s.name, s.species, s.season]} />
        {#if s.notes}<p>{s.notes}</p>{/if}
        {#if sectionMeta(s)}<p class="note">{sectionMeta(s)}</p>{/if}
        {#if s.changed}<p class="warn">{s.changed}</p>{/if}
      </div>{/each}
    <p class="warn">These notes come from an old printed guide. Access, seasons and dams may have changed.</p>
    <p class="note">Section points are estimated on the river line, not surveyed fishing spots.</p></Sec>{/if}
  {#if d.dams?.length}<Sec title="Dams on this river">
    {#each d.dams as s}<SiteRow ll={s.ll} parts={[s.name, s.town, s.fishway && 'fishway: ' + s.fishway, s.breach && 'breach: ' + s.breach]} />{/each}
    <p class="note">The dam survey can include dams that have since been removed.</p></Sec>{/if}
</div>
<div class="part" id="part-rules"><h3>Rules for {RULES_YEAR}</h3><Regs codes={d.regCodes ?? []} text={d.regs ?? ''} river /></div>
<div class="part" id="part-stocking"><h3>Stocking, {STOCKING_FROM}–{RULES_YEAR}</h3>
  {#if w.tier}<Stocking {d} />{:else}<p>No stocking information has been compiled for this water yet.</p>{/if}</div>
<div class="part" id="part-water">
  <h3>Water</h3>
  <Sec title="Size" rows={[['Length', dash(w.size, ' mi')], ['Stream order', dash(d.order)], ['Drainage', w.tier ? dash(d.drain, ' sq mi') : null], ['State id', w.id]]}>
    <p class="note">Length is measured from simplified state lines, so it runs slightly short.</p></Sec>
  <Sec title="Quality class" rows={[['Class (by length)', d.wq], ['Class mileage', d.wqMiles]]} />
  {#if d.wq}<p class="note">Water class is the legal goal, not a measured result.</p>{/if}
  <Sec title="Habitat" rows={[['Wild brook trout priority', d.bkt === 'Maintain barrier (do not connect)' ? 'Keep barrier' : d.bkt], ['Atlantic salmon watershed', d.salmonShed], ['Surveyed salmon habitat', d.salmonHab], ['Rainbow smelt habitat', d.smelt]]} />
  <Sec title="Towns crossed" text={d.towns} />
  <div class="links"><a target="_blank" rel="noopener" href="https://www.google.com/search?q={encodeURIComponent(w.name + ' Maine')}+fishing">Search the web for fishing info</a></div>
</div>
<p class="warn">Public state data and a printed fishing guide, compiled {AS_OF}. A blank regulation does not mean a stream is open or unrestricted. Check current MDIFW laws before fishing.</p>
