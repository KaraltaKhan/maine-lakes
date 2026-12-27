<script lang="ts" module>
  const PATHS = {
    explore: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
    species: 'M2 12c3-5 10-7 15-1l5-4v10l-5-4c-5 6-12 4-15-1zM7 11v.01M11.5 8.5c1.5 2 1.5 5 0 7',
    access: 'M3 13h18l-3 5H6zM11 13V3l7 7h-7M2 21.5c2-1 3-1 5 0s3 1 5 0 3-1 5 0 3 1 5 0',
    layers: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
    search: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.5 15.5L21 21',
    down: 'M5 9l7 7 7-7', x: 'M5 5l14 14M19 5L5 19', collapse: 'M12 5l-7 7 7 7M20 5l-7 7 7 7', filter: 'M3 6h18M6 12h12M10 18h4',
  };
  export type IconName = keyof typeof PATHS;
</script>
<script lang="ts">
  let { name, flip = false }: { name: IconName; flip?: boolean } = $props();
</script>
<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" style:transform={flip ? 'rotate(180deg)' : null}><path d={PATHS[name]} /></svg>
