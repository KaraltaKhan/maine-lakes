<script lang="ts">
  import { tick } from 'svelte';
  import { app, type Dialog, type LegalPage } from '../lib/app.svelte';
  import { fmt, LAWS_URL } from '../lib/data';
  import { LEGAL } from '../lib/legal';
  import { clearStored, gpc, privacy, setConsent, stored } from '../lib/prefs.svelte';
  import Ext from './ui/Ext.svelte';
  import Icon from './ui/Icon.svelte';

  let el: HTMLDialogElement, body = $state<HTMLElement>(), keep = $state(privacy.consent?.prefs ?? false);
  const page = $derived<LegalPage | null>(app.dialog && app.dialog in LEGAL ? app.dialog as LegalPage : null);
  const title = $derived(page ? 'Privacy and legal' : { share: 'Share this map', about: 'About Maine Lakes', cookies: 'Cookie settings' }[app.dialog as 'share']);
  $effect(() => {
    if (app.dialog === 'cookies') keep = privacy.consent?.prefs ?? false;
    if (app.dialog && !el.open) el.showModal();
    else if (!app.dialog && el.open) el.close();
  });
  $effect(() => { page; body?.scrollTo(0, 0); });
  async function copy() {
    try { await navigator.clipboard.writeText(location.href); app.dialog = null; app.notify('Link copied'); }
    catch { el.querySelector('input')?.select(); }
  }
  function choose(on: boolean) { setConsent(on); app.dialog = null; app.notify(on ? 'Map preferences will be remembered' : 'Optional storage is off'); }
  function forget() { clearStored(); app.dialog = null; app.notify('Saved choices deleted'); }
  function download() {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(stored(), null, 2)], { type: 'application/json' }));
    a.href = url; a.download = 'maine-lakes-my-data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function inside(e: MouseEvent) { const to = (e.target as HTMLElement).closest<HTMLElement>('[data-dialog]')?.dataset.dialog; if (to) app.dialog = to as Dialog; }
  function tabKey(e: KeyboardEvent & { currentTarget: HTMLElement }) {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], ids = Object.keys(LEGAL) as LegalPage[], list = e.currentTarget;
    if (!by || !page) return;
    e.preventDefault(); app.dialog = ids[(ids.indexOf(page) + by + ids.length) % ids.length];
    tick().then(() => list.querySelector<HTMLElement>('[aria-selected=true]')?.focus());
  }
</script>

<!-- Escape closes the dialog, and must not also reach the app's window handler -->
<dialog id="dialog" class={page ? 'legal' : ''} aria-label={title} bind:this={el} onclose={() => app.dialog = null} onkeydown={e => { if (e.key === 'Escape') e.stopPropagation(); }}>
  {#if app.dialog}
    <div class="pophead"><h2>{title}</h2><button class="iconbtn" aria-label="Close window" title="Close window" onclick={() => app.dialog = null}><Icon name="X" /></button></div>
    <div class="block">
      {#if page}
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="legaltabs" role="tablist" aria-label="Legal topics" onkeydown={tabKey}>{#each Object.entries(LEGAL) as [id, [name]]}<button role="tab" aria-controls="legalbody" aria-selected={id === page} tabindex={id === page ? 0 : -1} onclick={() => app.dialog = id as Dialog}>{name}</button>{/each}</div>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_click_events_have_key_events (its links and buttons take the keys) -->
        <div id="legalbody" class="legalbody" role="tabpanel" tabindex="0" bind:this={body} onclick={inside}><h3>{LEGAL[page][0]}</h3>{@html LEGAL[page][1]}</div>
      {:else if app.dialog === 'share'}
        <p>This link opens the same map view, water, search and filters.</p><input readonly aria-label="Atlas link" value={location.href}><p></p>
        <button class="primary wide" onclick={copy}><Icon name="Copy" />Copy link</button>
      {:else if app.dialog === 'cookies'}
        <p>Change this at any time. Rejecting optional storage does not limit the atlas.</p>
        <div class="ckrow"><div>Essential<span>Always on</span></div><p>Remembers the choice you make here for up to six months.</p></div>
        <div class="ckrow"><label>Map preferences<input type="checkbox" role="switch" bind:checked={keep}></label><p>Remembers your map style and visible layers on this device.</p></div>
        <div class="ckrow"><div>Analytics<span>Not used</span></div></div><div class="ckrow"><div>Advertising, sale or sharing<span>Not used</span></div></div>
        <p class="ckstatus">{privacy.consent ? `Optional storage is ${privacy.consent.prefs ? 'on' : 'off'}. Chosen ${new Date(privacy.consent.at).toLocaleDateString('en-US', { dateStyle: 'long' })}.` : 'No choice saved. Optional storage is off.'}{gpc ? ' Global Privacy Control detected: opt-out request honored.' : ''}</p>
        <div class="choices"><button onclick={() => choose(false)}>Reject optional</button><button onclick={() => choose(true)}>Accept optional</button><button onclick={() => choose(keep)}>Save choices</button></div><p></p>
        <button class="linkbtn" onclick={forget}>Delete my data</button> · <button class="linkbtn" onclick={download}>Download my data</button> · <button class="linkbtn" onclick={() => app.dialog = 'cookiepolicy'}>Cookie policy</button>
      {:else}
        <p>Explore {fmt(app.index?.lakes.length ?? 0)} lakes and ponds and {fmt(app.index?.rivers.length ?? 0)} rivers and streams. The default list leaves out rivers with no fishing information; use Filters to include them.</p>
        <p>The atlas combines historical records and approximate geographic matches. It is unsuitable for navigation. Check <Ext href={LAWS_URL}>Maine’s fishing laws</Ext> before fishing.</p>
        <h3>Data and map credits</h3>
        <p>Lakes, rivers, invasive plants, dams and water classes from Maine DEP; fish, stocking and rules from Maine IFW; stream habitat from Maine DMR; launches from the Maine GeoLibrary. River lengths and county boundaries are approximate.</p>
        <p>Roads and coastline © <Ext href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</Ext>, by <Ext href="https://openfreemap.org">OpenFreeMap</Ext> and <Ext href="https://www.openmaptiles.org/">OpenMapTiles</Ext>. Satellite imagery from <Ext href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</Ext>. Terrain by <Ext href="https://registry.opendata.aws/terrain-tiles/">Mapzen via AWS</Ext>, using USGS and SRTM elevation data. Town labels from USGS GNIS.</p>
        <p>Use / to search. Focus the map to pan with the arrow keys and zoom with + or −. Use Escape to close a panel.</p>
      {/if}
    </div>
  {/if}
</dialog>
