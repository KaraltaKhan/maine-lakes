<script lang="ts" module>
  export type Row = [label: string, value: string | number | null | undefined];
</script>
<script lang="ts">
  /* a titled block of the details; rows with nothing to say are left out */
  import type { Snippet } from 'svelte';
  let { title, rows = [], children }: { title: string; rows?: Row[]; children?: Snippet } = $props();
  const shown = $derived(rows.filter(r => r[1] != null && r[1] !== ''));
</script>
{#if shown.length || children}
  <section class="detailgroup"><h3>{title}</h3>
    {#each shown as [k, v]}<div class="kv"><span>{k}</span><span>{v}</span></div>{/each}
    {@render children?.()}</section>
{/if}
