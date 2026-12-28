<script lang="ts">
  /* a link to another site */
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  let { href, cls, children }: { href: string; cls?: string; children: Snippet } = $props();
</script>
<a class={cls} target="_blank" rel="noopener" {href}>{@render children()}<Icon name="ExternalLink" size={15} /></a>
