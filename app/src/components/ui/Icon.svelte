<script lang="ts">
  import { ICONS, type IconName } from '../../lib/icons';
  let { name, size = 0 }: { name: IconName; size?: number } = $props();
</script>
<svg class="icon" style:--s={size ? size + 'px' : null} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html ICONS[name]}</svg>
