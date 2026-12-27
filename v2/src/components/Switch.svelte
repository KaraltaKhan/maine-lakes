<script lang="ts">
  let { label, on, set, color = '', mark = '', count, disabled = false }: { label: string; on: boolean; set: (v: boolean) => void; color?: string; mark?: string; count?: number; disabled?: boolean } = $props();
</script>
<button class="switch" role="switch" aria-checked={on} {disabled} onclick={() => set(!on)}>
  {#if color}<span class="sw {mark}" style:--c={color}></span>{/if}
  <span>{label}{#if count != null}&nbsp;<small>{count.toLocaleString('en-US')}</small>{/if}</span><span class="switch__track"></span>
</button>
