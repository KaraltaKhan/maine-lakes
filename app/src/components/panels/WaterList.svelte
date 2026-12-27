<script lang="ts">
  /* Draws only the rows in view. The list is one Tab stop; arrow keys move between rows. */
  import { tick } from 'svelte';
  import { app } from '../../lib/app.svelte';
  import Glyph from '../ui/Glyph.svelte';
  import Icon from '../ui/Icon.svelte';
  import { CATEGORIES, closureOf, colorOf, idLabel, isLake, sizeOf, type Water } from '../../lib/data';

  let { items, label }: { items: Water[]; label: string } = $props();
  let box = $state<HTMLDivElement>(), top = $state(0), height = $state(400), at = $state(0), ROW = $state(76);
  const first = $derived(Math.max(0, Math.floor(top / ROW) - 4));
  const rows = $derived(items.slice(first, first + Math.ceil(height / ROW) + 9));
  const tabRow = $derived(Math.min(Math.max(at, first), first + rows.length - 1)); /* always a row that exists */
  /* a new list starts at the top; coming back to the list keeps its place */
  let back = app.listScroll;
  $effect(() => { items; const y = back; back = 0; at = 0; top = app.listScroll = y; box?.scrollTo(0, y); });

  async function onkeydown(e: KeyboardEvent) {
    const page = Math.max(1, Math.floor(height / ROW) - 1);
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page, Home: -Infinity, End: Infinity }[e.key];
    if (step == null || !box) return;
    e.preventDefault();
    at = Math.max(0, Math.min(items.length - 1, tabRow + step));
    if (at * ROW < box.scrollTop) box.scrollTop = at * ROW;
    else if ((at + 1) * ROW > box.scrollTop + height) box.scrollTop = (at + 1) * ROW - height;
    top = box.scrollTop;
    await tick();
    box.querySelector<HTMLElement>(`[data-i="${at}"]`)?.focus({ preventScroll: true });
  }
  /* the row height is set in atlas.css; short windows have a smaller one */
  $effect(() => { height; if (box) ROW = parseFloat(getComputedStyle(box).getPropertyValue('--row')) || 76; });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div id="list" bind:this={box} bind:clientHeight={height} onscroll={() => { top = app.listScroll = box!.scrollTop; }} {onkeydown} role="list" aria-label={label}>
  <div style:height="{items.length * ROW}px" role="presentation"></div>
  {#each rows as w, k (w.id)}
    <div class="slot" style:top="{(first + k) * ROW}px" role="listitem" aria-setsize={items.length} aria-posinset={first + k + 1}>
      <button class="row" data-id={w.id} data-i={first + k} tabindex={first + k === tabRow ? 0 : -1} aria-current={app.selected === w ? 'true' : undefined}
        onpointerenter={e => { if (e.pointerType === 'mouse') app.hovered = w; }}
        onpointerleave={e => { if (e.pointerType === 'mouse' && app.hovered === w) app.hovered = null; }}
        onclick={() => { at = first + k; app.open(w, 'list'); }}>
        <Glyph id={w.id} color={colorOf(w)} line={!isLake(w)} />
        <span class="watername"><b>{w.name}</b><small>{#if closureOf(w)?.whole}<span class="shut">Closed</span> {/if}{w.cty.join(', ')}{w.cty.length === 1 && !w.cty[0].includes('(') ? ' County' : ''}</small>{#if app.ambiguous(w)}<small>{idLabel(w)}</small>{/if}<span class="sr">{isLake(w) ? CATEGORIES[w.cat].name : 'River'}</span></span><span class="area">{sizeOf(w)}</span><Icon name="ChevronRight" />
      </button>
    </div>
  {/each}
</div>
