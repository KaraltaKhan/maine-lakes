<script lang="ts">
  import { app } from '../../lib/app.svelte';
  import { LAWS_URL, lawPageUrl, RULES_YEAR, rulesOutdated } from '../../lib/data';
  import Ext from '../ui/Ext.svelte';
  import Group from '../ui/Group.svelte';
  import Warning from '../ui/Warning.svelte';
  import { clock } from './clock.svelte';
  let { codes, text, river = false, page, note, see = [] }: { codes: string[]; text: string; river?: boolean; page?: number; note?: string; see?: { name: string; id?: string }[] } = $props();
  const now = clock();
</script>
{#if rulesOutdated(now())}<Warning title="These are the {RULES_YEAR} rules and they may have changed."><p>Check the current MDIFW law book before fishing.</p></Warning>{/if}
<Warning title="Check the current law book before fishing"><p>Rules may vary by season, tributary and section. General fishing law always applies.{#if river}{' '}Tidal waters are managed by the Department of Marine Resources, whose rules are not included here.{/if}</p>
  <Ext href={LAWS_URL}>Current Maine fishing laws</Ext></Warning>
<Group title="Special fishing laws">
  {#if note}<p><strong>{note}</strong></p>{/if}
  {#if text}<p class="sub">Official MDIFW {RULES_YEAR} wording. A rule may cover only part of the water.</p><p class="regtxt">{text}</p>
  {:else}
    {#if !codes.length}<p><strong>No special rules are listed here for this water.</strong> That does not mean it is open or unrestricted: general fishing law still applies.</p>{/if}
    <p>It may be listed in the law book under another name, an area or a connected water.</p>
  {/if}
  {#each see as s}
    {#if s.id && app.find(s.id)}<p><button class="textbtn" onclick={() => app.open(app.find(s.id!))}>See also: {s.name}</button></p>
    {:else}<p>See also: {s.name}. <Ext href={lawPageUrl()}>Look it up in the law book (PDF)</Ext></p>{/if}
  {/each}
  <Ext cls="outline" href={lawPageUrl(page)}>{RULES_YEAR} fishing law book{page ? `, page ${page} of the PDF` : ' (PDF)'}</Ext>
</Group>
{#if codes.length}<Group title="What the codes mean">
  {#if text}<p class="sub">A code may cover only part of the water, part of the year or some anglers. The wording above says which.</p>{/if}
  <dl class="codes">{#each codes as c}<dt>{c}</dt><dd>{app.index?.codes[c] ?? 'See the MDIFW law book.'}</dd>{/each}</dl></Group>{/if}
