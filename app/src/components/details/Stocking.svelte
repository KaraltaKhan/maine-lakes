<script lang="ts">
  import { AS_OF, fmt, fmtDate, STOCKING_FROM, type LakeDetail, type RiverDetail } from '../../lib/data';
  import Ext from '../ui/Ext.svelte';
  import Group from '../ui/Group.svelte';
  import Stats from '../ui/Stats.svelte';
  let { d }: { d: LakeDetail | RiverDetail } = $props();
  const rows = $derived(('stock' in d && d.stock) || null); /* by species, where the state reports agree */
  /* "Brook trout (last 2026)" */
  const fish = $derived((d.stocked ?? []).map(s => /^(.*?) \(last (\d{4})\)$/.exec(s) ?? [s, s, '']));
</script>
<Group title="Stocking history">
  {#if rows || fish.length}
    <p class="sub">All species</p>
    <Stats items={[['Last stocked', fmtDate(d.lastStocked)], ['Total fish', d.totalStocked == null ? null : fmt(d.totalStocked)], ['Years stocked', d.yearsStocked]]} />
    <div class="tablewrap" style="margin-top:14px">
      {#if rows}<table><thead><tr><th>Species</th><th>Last stocked</th><th>Fish released</th><th>Years</th></tr></thead><tbody>{#each rows as [name, last, total, years]}<tr><td>{name}</td><td>{fmtDate(last)}</td><td>{fmt(total)}</td><td>{years}</td></tr>{/each}</tbody></table>
      {:else}<table><thead><tr><th>Species</th><th>Last year stocked</th></tr></thead><tbody>{#each fish as [, name, year]}<tr><td>{name}</td><td>{year}</td></tr>{/each}</tbody></table>{/if}
    </div>
  {:else}<p>No matching stocking records. This water may appear under another name.</p>{/if}
</Group>
<p class="sub last">State reports from {STOCKING_FROM} through {fmtDate(AS_OF)}. 2026 figures are preliminary. Matching by water name and town is approximate.</p>
<Ext cls="outline" href="https://www1.maine.gov/ifw/fishing-boating/fishing/fish-stocking-report.html">View official stocking reports</Ext>
