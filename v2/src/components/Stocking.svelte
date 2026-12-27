<script lang="ts">
  import { fmt, type LakeDetail, type RiverDetail } from '../lib/data';
  import Sec from './Sec.svelte';
  let { d }: { d: LakeDetail | RiverDetail } = $props();
</script>
{#if d.stocked?.length}
  <Sec title="Stocking 2010–2026" rows={[['Species', d.stocked.join('; ')], ['Last stocked', d.lastStocked], ['Total fish stocked', d.totalStocked == null ? null : fmt(d.totalStocked)], ['Years stocked', d.yearsStocked]]} />
{:else}<Sec title="Stocking 2010–2026" text="No stocking recorded." />{/if}
