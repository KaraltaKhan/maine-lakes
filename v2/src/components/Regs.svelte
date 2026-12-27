<script lang="ts">
  import { app } from '../lib/app.svelte';
  let { codes, text, river = false }: { codes: string[]; text: string; river?: boolean } = $props();
</script>
<div>
  {#if !codes.length && !text}
    <div class="sec"><h3>Special regulations (2026)</h3><p>None listed here for this water. That does not mean it is open or unrestricted: general fishing law still applies.</p></div>
  {:else}
    {#if codes.length}<div class="sec"><h3>Special regulations (2026)</h3>
      {#each codes as c}<div class="rule"><b>{c}</b><span>{app.index?.codes[c] ?? 'See the MDIFW law book.'}</span></div>{/each}</div>{/if}
    {#if text}<div class="sec"><h3>{codes.length ? 'Official wording' : 'Special regulations (2026): official wording'}</h3><p class="regtxt">{text}</p></div>{/if}
    <div class="sec"><p class="warn">Official MDIFW 2026 wording. A rule may cover only part of the water. General fishing law always applies; check the current MDIFW law book before fishing.</p></div>
  {/if}
  {#if river}<div class="sec"><p class="warn">Tidal waters are managed by the Department of Marine Resources, whose rules are not included here.</p></div>{/if}
  <div class="sec links"><a target="_blank" rel="noopener" href="https://www1.maine.gov/ifw/docs/25-MDIFW-23-FISHING-LAWBOOK-2026.pdf">MDIFW 2026 fishing law book (PDF)</a></div>
</div>
