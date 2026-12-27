<script lang="ts">
  let { items }: { items: [string, string | number | null | undefined][] } = $props();
</script>
<dl class="stats">{#each items as [k, v]}<div><dt>{k}</dt><dd>{v == null || v === '' ? 'n/a' : v}</dd></div>{/each}</dl>
