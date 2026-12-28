<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  let { title, children }: { title: string; children?: Snippet } = $props();
</script>
<div class="warning"><Icon name="TriangleAlert" /><div><strong>{title}</strong>{@render children?.()}</div></div>
