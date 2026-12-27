<script lang="ts" generics="T extends string | number">
  let { label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: [T, string][] } = $props();
</script>
<label class="combo">{label}<select value={String(value)} onchange={e => set(options[e.currentTarget.selectedIndex][0])}>{#each options as [v, t]}<option value={String(v)}>{t}</option>{/each}</select></label>
