<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../../lib/app.svelte';
  import { COUNTIES, NUMBER_OPTIONS } from '../../lib/data';
  import Check from '../ui/Check.svelte';
  import Combo from '../ui/Combo.svelte';
  import FishList from './FishList.svelte';
  import Icon from '../ui/Icon.svelte';
  const f = $derived(app.filters);
  const hasBook = $derived(!!app.index?.rivers.some(r => r.book));
  let closer: HTMLButtonElement, box: HTMLElement;
  const opener = document.activeElement as HTMLElement | null;
  /* closing gives focus back, unless it has already moved elsewhere */
  function restore() {
    if (document.activeElement !== document.body && !box.contains(document.activeElement)) return;
    (opener && opener !== document.body && opener.isConnected ? opener : document.querySelector<HTMLElement>('.headfilter'))?.focus();
  }
  onMount(() => closer.focus({ preventScroll: true }));
  /* it slides down from behind the header, as in the original */
  const slide = (_: Element) => ({ duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 300, css: (t: number) => `transform:translateY(calc(${(1 - (1 - (1 - t) ** 3)) * -100}% - ${(1 - t) * 24}px))` });
</script>
<div id="filterpanel" role="dialog" aria-label="Filters" bind:this={box} transition:slide onoutrostart={restore}>
  <div class="pophead"><h2>Filters</h2><button class="iconbtn" bind:this={closer} aria-label="Close filters" title="Close filters" onclick={() => app.filtersOpen = false}><Icon name="X" /></button></div>
  <div class="filterbody">
    <section class="block">
      <Combo label="Water type" value={app.kind} set={k => { if (k !== 'some' && k !== 'off') app.setKind(k); }} options={[['', 'All waters'], ['lakes', 'Lakes & ponds'], ['rivers', 'Rivers & streams'],
        ...(app.kind === 'some' ? [['some', 'Some layers hidden'] as [typeof app.kind, string]] : app.kind === 'off' ? [['off', 'All layers hidden'] as [typeof app.kind, string]] : [])]} />
      <Combo label="County" value={f.county} set={c => app.setCounty(c)} options={[['', 'All counties'], ...COUNTIES.map((c): [string, string] => [c, c])]} />
      <details open={!!f.species.length}><summary>Fish species{f.species.length ? ` (${f.species.length})` : ''}</summary><FishList /></details>
      <Check label="Public launch or access point" on={f.launch} set={v => f.launch = v} />
      <Combo label="Stocked" value={f.stocked} set={n => f.stocked = n} options={[[0, 'Any'], ...NUMBER_OPTIONS.stocked]} />
    </section>
    <section class="block"><h3>Lakes only</h3>
      <Combo label="Surface area" value={f.minAcres} set={n => app.only('lakes', { minAcres: n })} options={[[0, 'Any'], ...NUMBER_OPTIONS.minAcres]} />
      <Combo label="Max depth" value={f.minDepth} set={n => app.only('lakes', { minDepth: n })} options={[[0, 'Any'], ...NUMBER_OPTIONS.minDepth]} />
      <Check label="Selected fish are principal game fish" disabled={!f.species.length} on={f.principal} set={v => app.only('lakes', { principal: v })} />
      <Check label="Native brook trout water" on={f.heritage} set={v => app.only('lakes', { heritage: v })} />
      <Check label="Not infested with invasive plants" on={f.clean} set={v => app.only('lakes', { clean: v })} />
      <Check label="Crystal-clear water" on={f.clear} set={v => app.only('lakes', { clear: v })} />
    </section>
    <section class="block"><h3>Rivers only</h3>
      {#if hasBook}<Check label="Has fishing-guide notes (book)" on={f.book} set={v => app.only('rivers', { book: v })} />{/if}
      <Check label="Listed in special regulations" on={f.regs} set={v => app.only('rivers', { regs: v })} />
      <Check label="Has a dam" on={f.dam} set={v => app.only('rivers', { dam: v })} />
      <Check label="Include rivers with limited information" on={f.allRivers} set={v => f.allRivers = v} />
    </section>
  </div>
  <div class="foot"><button class="textbtn" onclick={() => app.reset()}>Reset</button><button class="primary" onclick={() => app.filtersOpen = false}>Show {app.summary}</button></div>
</div>
