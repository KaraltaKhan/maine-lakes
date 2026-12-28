<script lang="ts">
  /* the links at the foot of the sidebar; on phones they are the More panel */
  import { app } from '../../lib/app.svelte';
  import { LAWS_URL } from '../../lib/data';
  import Ext from '../ui/Ext.svelte';
  import Icon from '../ui/Icon.svelte';
  let { side = false }: { side?: boolean } = $props();
</script>
{#if side}
  <a class="sideopt rulebefore" href={LAWS_URL} target="_blank" rel="noopener"><Icon name="BookOpen" />Fishing laws</a>
  <button class="sideopt" onclick={() => app.dialog = 'share'}><Icon name="Share2" />Share map</button>
  <button class="sideopt rulebefore" onclick={() => app.dialog = 'cookies'}><Icon name="Cookie" />Cookie settings</button>
  <button class="sideopt" onclick={() => app.dialog = 'privacy'}><Icon name="FileText" />Privacy and legal</button>
  <button class="sideopt" onclick={() => app.dialog = 'about'}><Icon name="Info" />About</button>
{:else}
  <section class="block morelist"><Ext href={LAWS_URL}>Fishing laws</Ext>
    <button onclick={() => app.dialog = 'share'}><Icon name="Share2" />Share map</button>
    <button onclick={() => app.dialog = 'cookies'}><Icon name="Cookie" />Cookie settings</button>
    <button onclick={() => app.dialog = 'privacy'}><Icon name="FileText" />Privacy and legal</button>
    <button onclick={() => app.dialog = 'about'}><Icon name="Info" />About and map credits</button></section>
{/if}
