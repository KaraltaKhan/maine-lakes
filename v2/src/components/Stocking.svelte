<script lang="ts">
  import { fmt, fmtDate, type LakeDetail, type RiverDetail } from '../lib/data';
  import Sec from './Sec.svelte';
  let { d }: { d: LakeDetail | RiverDetail } = $props();
</script>
{#if d.stocked?.length}
  <Sec title="Released here" text={d.stocked.join('; ')} rows={[['Last stocked', fmtDate(d.lastStocked)], ['Total fish stocked', d.totalStocked == null ? null : fmt(d.totalStocked)], ['Years stocked', d.yearsStocked]]} />
{:else}<p>No stocking recorded.</p>{/if}
