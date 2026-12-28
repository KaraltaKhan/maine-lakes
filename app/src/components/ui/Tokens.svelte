<script lang="ts">
  import { PROTECTED_SPECIES } from '../../lib/data';
  let { list, empty = 'Unknown' }: { list: string[]; empty?: string } = $props();
</script>
{#if list.length}<div class="tokens">{#each list as t}<span>{t}{PROTECTED_SPECIES.includes(t) ? ' (protected)' : ''}</span>{/each}</div>{:else}<p class="sub">{empty}</p>{/if}
