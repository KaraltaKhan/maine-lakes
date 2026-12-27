<script lang="ts" module>
  export type Row = [label: string, value: string | number | null | undefined, alert?: boolean];
</script>
<script lang="ts">
  /* a titled block of facts; draws nothing when it has nothing to say */
  import type { Snippet } from 'svelte';
  let { title, rows = [], text = '', children }: { title: string; rows?: Row[]; text?: string; children?: Snippet } = $props();
  const shown = $derived(rows.filter(r => r[1] != null && r[1] !== ''));
</script>
{#if shown.length || text || children}
  <div class="sec"><h3>{title}</h3>
    {#each shown as [k, v, alert]}<div class="kv"><span>{k}</span><span class={{ alert }}>{v}</span></div>{/each}
    {#if text}<p>{text}</p>{/if}
    {@render children?.()}
  </div>
{/if}
