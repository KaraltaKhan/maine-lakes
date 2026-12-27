<script lang="ts">
  let { list, empty = 'Unknown' }: { list: string[]; empty?: string } = $props();
</script>
{#if list.length}<div class="tokens">{#each list as t}<span>{t}</span>{/each}</div>{:else}<p class="sub">{empty}</p>{/if}
