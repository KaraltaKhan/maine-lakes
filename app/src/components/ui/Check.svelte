<script lang="ts">
  let { label, on, set, sw = false, dot = '', count, disabled = false }: { label: string; on: boolean; set: (v: boolean) => void; sw?: boolean; dot?: string; count?: string; disabled?: boolean } = $props();
</script>
{#if sw}
  <label>{#if dot}<span class="dot" style:--color={dot}></span>{/if}{label}{#if count}<small>{count}</small>{/if}<input type="checkbox" role="switch" {disabled} checked={on} onchange={e => set(e.currentTarget.checked)}></label>
{:else}
  <label><input type="checkbox" {disabled} checked={on} onchange={e => set(e.currentTarget.checked)}>{label}{#if count}<small>{count}</small>{/if}</label>
{/if}
