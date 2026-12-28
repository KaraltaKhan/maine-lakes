<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { gpc, setConsent } from '../lib/prefs.svelte';
  function choose(on: boolean) { app.notify(!setConsent(on) ? 'Not saved. This browser is blocking storage.' : on ? 'Map preferences will be remembered' : 'Optional storage is off'); }
</script>
<section id="cookiebar" aria-label="Cookie choices"><h2>Your cookie choices</h2>
  <p>We use no advertising or analytics cookies. With your permission, this browser can remember your map style and layers. {#if gpc}Your Global Privacy Control signal is honored. {/if}<button class="linkbtn" onclick={() => app.dialog = 'cookiepolicy'}>Cookie policy</button></p>
  <div class="choices"><button onclick={() => choose(false)}>Reject optional</button><button onclick={() => choose(true)}>Accept optional</button><button onclick={() => app.dialog = 'cookies'}>Choose</button></div></section>
