<script lang="ts">
  import { app } from '../../lib/app.svelte';
  import { fmt, PROTECTED_SPECIES } from '../../lib/data';
  import Check from '../ui/Check.svelte';
  const TOP = ['Brook trout', 'Lake trout', 'Landlocked salmon', 'Smallmouth bass', 'Largemouth bass', 'Brown trout', 'Rainbow trout', 'Northern pike', 'White perch', 'Chain pickerel'];
  const f = $derived(app.filters), counts = $derived(app.counts);
  const names = $derived(app.index?.species ?? []);
  const top = $derived(TOP.map(n => names.indexOf(n)).filter(i => i >= 0));
  const rest = $derived(names.map((_, i) => i).filter(i => !top.includes(i) && (counts.lakes[i] || counts.rivers[i])).sort((a, b) => names[a].localeCompare(names[b])));
  const nameOf = (i: number) => names[i] === 'Bass' ? 'Bass (kind not recorded)' : PROTECTED_SPECIES.includes(names[i]) ? `${names[i]} (protected)` : names[i];
</script>
{#snippet one(i: number)}<Check label={nameOf(i)} count="{fmt(counts.lakes[i] ?? 0)} · {fmt(counts.rivers[i] ?? 0)}" on={f.species.includes(i)} set={() => app.toggleSpecies(i)} />{/snippet}
<div class="tabs"><button aria-pressed={!f.all} onclick={() => f.all = false}>Match any</button><button aria-pressed={f.all} onclick={() => f.all = true}>Match all</button></div>
<p class="sub">Counts show lakes · rivers</p>
{#each top as i (i)}{@render one(i)}{/each}
<details open={rest.some(i => f.species.includes(i))}><summary>More species</summary>{#each rest as i (i)}{@render one(i)}{/each}</details>
