<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { LAWBOOK_URL, RULES_YEAR, rulesOutdated } from '../lib/data';
  let { codes, text, river = false }: { codes: string[]; text: string; river?: boolean } = $props();
</script>
<div>
  {#if rulesOutdated()}<p class="warn warn--red"><b>These are the {RULES_YEAR} rules and they may have changed.</b> Check the current MDIFW law book before fishing: <a style="color:inherit" target="_blank" rel="noopener" href="https://www.maine.gov/ifw/fishing-boating/fishing/laws-rules/index.html">MDIFW fishing laws and rules</a>.</p>{/if}
  {#if !codes.length && !text}
    <div class="sec"><p>No special rules are listed here for this water. That does not mean it is open or unrestricted: general fishing law still applies.</p></div>
  {:else}
    {#if text}<div class="sec"><h4>Official wording</h4><p class="regtxt">{text}</p></div>{/if}
    {#if codes.length}<div class="sec"><h4>What the codes mean</h4>
      {#if text}<p class="note">A code may cover only part of the water, part of the year or some anglers. The wording above says which.</p>{/if}
      {#each codes as c}<div class="rule"><b>{c}</b><span>{app.index?.codes[c] ?? 'See the MDIFW law book.'}</span></div>{/each}</div>{/if}
    <div class="sec"><p class="warn">Official MDIFW {RULES_YEAR} wording. A rule may cover only part of the water. General fishing law always applies; check the current MDIFW law book before fishing.</p></div>
  {/if}
  {#if river}<div class="sec"><p class="warn">Tidal waters are managed by the Department of Marine Resources, whose rules are not included here.</p></div>{/if}
  <div class="sec links"><a target="_blank" rel="noopener" href={LAWBOOK_URL}>MDIFW {RULES_YEAR} fishing law book (PDF)</a></div>
</div>
