<script lang="ts">
  /* Sets a water's name to the full measure by changing the width of the letters, not their height:
     Long Pond runs wide, Mooselookmeguntic runs narrow. Names too long for that wrap. */
  let { name, id, el = $bindable() }: { name: string; id: string; el?: HTMLElement } = $props();
  let span: HTMLElement, box = $state(0);
  function fit() {
    if (!el || !span) return;
    const room = el.clientWidth;
    const set = (w: number) => { span.style.fontStretch = w + '%'; return span.offsetWidth; };
    if (!room) return;
    el.classList.remove('is-long');
    const narrow = set(62);
    if (narrow > room) { el.classList.add('is-long'); span.style.fontStretch = '75%'; return; }
    /* width grows about evenly with stretch, so two measurements are enough to aim */
    const wide = set(125);
    if (wide <= room) return;
    let w = Math.floor(62 + 63 * (room - narrow) / (wide - narrow));
    while (w > 62 && set(w) > room) w = Math.max(62, w - 2);
  }
  $effect(() => { name; box; fit(); });
  $effect(() => { document.fonts.ready.then(fit); });
</script>
<h2 class="fit" {id} tabindex="-1" bind:this={el} bind:clientWidth={box}><span bind:this={span}>{name}</span></h2>
