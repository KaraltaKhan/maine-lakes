<script lang="ts">
  import { fmt, fmtDate, RULES_YEAR, STOCKING_FROM, type LakeDetail, type RiverDetail } from '../../lib/data';
  import Ext from '../ui/Ext.svelte';
  import Group from '../ui/Group.svelte';
  import Stats from '../ui/Stats.svelte';
  let { d }: { d: LakeDetail | RiverDetail } = $props();
  /* "Brook trout (last 2026)" */
  const fish = $derived((d.stocked ?? []).map(s => /^(.*?) \(last (\d{4})\)$/.exec(s) ?? [s, s, '']));
</script>
<Group title="Stocking history">
  {#if fish.length}
    <Stats items={[['Last stocked', fmtDate(d.lastStocked)], ['Total fish', d.totalStocked == null ? null : fmt(d.totalStocked)], ['Years stocked', d.yearsStocked]]} />
    <div class="tablewrap" style="margin-top:14px"><table><thead><tr><th>Species</th><th>Last stocked</th></tr></thead><tbody>{#each fish as [, name, year]}<tr><td>{name}</td><td>{year}</td></tr>{/each}</tbody></table></div>
  {:else}<p>No matching stocking records. This water may appear under another name.</p>{/if}
</Group>
<p class="sub last">State reports from {STOCKING_FROM} through {RULES_YEAR}. Matching by water name and town is approximate.</p>
<Ext cls="outline" href="https://www1.maine.gov/ifw/fishing-boating/fishing/fish-stocking-report.html">View official stocking reports</Ext>
