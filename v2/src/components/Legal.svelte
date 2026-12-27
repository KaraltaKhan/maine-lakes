<script lang="ts">
  import { LAWBOOK_URL } from '../lib/data';
  import Icon from './Icon.svelte';

  let opener: HTMLButtonElement, dialog: HTMLDialogElement;
</script>

<button class="btn" bind:this={opener} aria-haspopup="dialog" onclick={() => dialog.showModal()}>Privacy and legal</button>

<!-- Escape still closes the dialog, but must not also reach the app's window handler -->
<dialog class="legal" bind:this={dialog} aria-labelledby="legalTitle" onkeydown={e => { if (e.key === 'Escape') e.stopPropagation(); }} onclose={() => opener?.focus()}>
  <div class="legal__head"><h2 id="legalTitle">Privacy and legal</h2><button class="btn btn--icon" aria-label="Close" onclick={() => dialog.close()}><Icon name="x" /></button></div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (so that the keyboard can scroll it) -->
  <div class="legal__body" tabindex="0">
    <h3>Privacy</h3>
    <p>Maine Lakes has no accounts, ads or analytics.</p>
    <p>Map backgrounds come from other services, which receive your IP address and the map area you view:</p>
    <ul>
      <li>OpenFreeMap (tiles.openfreemap.org) for Field, Street and Dark. Field is the starting map, so this happens as soon as the atlas opens.</li>
      <li>USGS (basemap.nationalmap.gov) when you choose Topo or Satellite.</li>
    </ul>
    <p>The web host receives normal connection data, such as your IP address and the files your browser asks for.</p>
    <p>Your location is requested only when you press the location button. It is used in your browser, and the atlas does not upload your coordinates. The map moves to where you are, though, so the map service receives that area, and the address bar (and so your browser history) shows that map position.</p>
    <p>The address bar holds the map position, the selected water, your search text and your filters. Anyone you give the link to can see them, and the web host receives the search, water and filters when the link is opened or reloaded.</p>
    <p>The atlas does not use cookies or save anything in your browser’s storage.</p>
    <p>Links to Maine’s law book and other sources, Google searches, Google Maps directions and map credits open other sites, which have their own privacy policies. A Google search or directions link sends Google the water or destination.</p>

    <h3>Terms and safety</h3>
    <p>This atlas is independent and is not an official source. It is not run or endorsed by the State of Maine or the Maine Department of Inland Fisheries and Wildlife.</p>
    <p>The fishing rules shown here may be incomplete or out of date and do not give permission to fish. Check <a href={LAWBOOK_URL} target="_blank" rel="noopener">Maine’s current fishing laws</a> before you fish.</p>
    <p>Do not use the map for navigation. Depths, shorelines, launches and dams may be wrong or out of date. A listed launch or mapped water does not prove public access. Respect private and tribal land.</p>

    <h3>Contact</h3>
    <p>soup6 (GitHub)<br><a href="mailto:bugbountysoup@proton.me">bugbountysoup@proton.me</a></p>
  </div>
</dialog>
