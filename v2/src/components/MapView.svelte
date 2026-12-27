<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { addProtocol, AttributionControl, FullscreenControl, GeolocateControl, type GeoJSONSource, Map as GlMap, NavigationControl, Popup, removeProtocol, setWorkerUrl, type MapGeoJSONFeature } from 'maplibre-gl';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
  import { Protocol } from 'pmtiles';
  import { app, MAINE } from '../lib/app.svelte';
  import { isLake, type Index, type Water } from '../lib/data';
  import { CLICKABLE, compose, lakePoints, loadBase, viewFilters, type View } from '../lib/style';

  let { drawerHeight }: { drawerHeight: number } = $props();
  let host: HTMLDivElement;
  let map = $state.raw<GlMap | null>(null);
  let ready = $state(false);
  let failed = $state(false);
  let popup: Popup | null = null;
  let gone = false;
  let flySeq = 0;
  let populatedIndex: Index | null = null;
  let hoverTarget: { source: string; sourceLayer?: string; id: string } | null = null;

  const tiered = $derived(app.index?.rivers.filter(r => r.tier).length ?? 0);
  const view = $derived.by((): View => {
    const { lakes, rivers } = app.matches, loaded = app.index, sel = app.selected?.id ?? '';
    const isTier = !!loaded && rivers.length === tiered && rivers.every(r => r.tier);
    const hasFilterUrl = !loaded && !!location.search;
    return {
      lakes: !loaded ? (hasFilterUrl ? [] : null) : lakes.length === loaded.lakes.length ? null : lakes.map(l => l.id),
      rivers: !loaded ? (hasFilterUrl ? [] : 'tier') : rivers.length === loaded.rivers.length ? null
        : isTier ? 'tier' : rivers.map(r => r.id),
      few: !!loaded && lakes.length + rivers.length <= 150,
      county: app.filters.county, selected: sel,
      selectedInLakes: !!sel && !!loaded && lakes.some(l => l.id === sel),
      selectedInRivers: !!sel && !!loaded && rivers.some(r => r.id === sel),
      marks: { ...app.marks },
    };
  });

  function setHover(w: Water | null) {
    if (!map || !ready || (hoverTarget?.id ?? '') === (w?.id ?? '')) return; /* each change redraws the map */
    if (hoverTarget) {
      try { map.setFeatureState(hoverTarget, { hover: false }); } catch {}
      hoverTarget = null;
    }
    if (!w) return;
    const isL = isLake(w);
    const hasShape = !!w.box;
    const next = hasShape
      ? { source: 'atlas', sourceLayer: isL ? 'lakes' : 'rivers', id: w.id }
      : { source: isL ? 'atlas-lakePoints' : 'atlas-riverPoints', id: w.id };
    try { map.setFeatureState(next, { hover: true }); hoverTarget = next; } catch {}
  }

  /* keep where we fly to clear of the panel, toolbar and drawer */
  function padding() {
    const { clientWidth: x, clientHeight: y } = host, m = app.mobile;
    return {
      left: 24, right: Math.min(!m && app.selected && innerWidth >= 1240 ? 480 : 72, x * 0.55),
      top: Math.min(m ? 72 : 64, y * 0.25), bottom: Math.min((m && app.selected ? drawerHeight : 0) + (m ? 24 : 48), y * 0.6),
    };
  }

  function showPopup(f: MapGeoJSONFeature, at: [number, number]) {
    const p = f.properties as Record<string, string>;
    const el = document.createElement('div');
    const add = (tag: string, text: string, cls = '') => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; el.appendChild(n); return n; };
    add('b', p.title); add('p', p.water); if (p.text) add('p', p.text);
    if (f.layer.id === 'atlas-dams') add('p', 'The dam survey can include dams that have since been removed.', 'note');
    const b = add('button', 'Open details', 'linkbtn');
    b.onclick = () => { popup?.remove(); app.open(app.find(p.owner)); };
    popup?.remove();
    popup = new Popup({ maxWidth: '280px' }).setLngLat(at).setDOMContent(el).addTo(map!);
  }

  onMount(() => {
    let frame = 0, m: GlMap | undefined;
    gone = false;
    addProtocol('pmtiles', new Protocol().tile);
    setWorkerUrl(new URL(workerUrl, document.baseURI).href);
    const first = app.base;
    loadBase(first).then(({ style, ok }) => {
      if (gone) return;
      if (!ok) app.notify('The background map could not load. Lakes, rivers and all the data still work.');
      shownBase = first; /* if another was picked meanwhile, the effect below loads it */
      const startIndex = untrack(() => app.index);
      populatedIndex = startIndex;
      m = new GlMap({
        container: host, style: compose(style, first, untrack(() => view), startIndex), hash: true, bounds: MAINE, fitBoundsOptions: { padding: padding() },
        maxBounds: [-76, 39.5, -62.5, 50], minZoom: 5.5, maxZoom: 18, attributionControl: false,
        dragRotate: false, pitchWithRotate: false, touchPitch: false,
        canvasContextAttributes: { antialias: false, powerPreference: 'high-performance' },
        fadeDuration: 150, pixelRatio: Math.min(devicePixelRatio, 2), maxTileCacheZoomLevels: 8, cancelPendingTileRequestsWhileZooming: true,
      });
      m.touchZoomRotate.disableRotation(); m.keyboard.disableRotation();
      m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
      const locate = new GeolocateControl({ positionOptions: { enableHighAccuracy: true, timeout: 10000 }, fitBoundsOptions: { maxZoom: 12 } });
      locate.on('outofmaxbounds', () => { app.notify('Your location is outside this map of Maine.'); });
      locate.on('error', () => { app.notify('Your location is not available. Allow location access for this site, then try again.'); });
      m.addControl(locate, 'top-right');
      m.addControl(new FullscreenControl({ container: host.parentElement! }), 'top-right');
      m.addControl(new AttributionControl({ compact: true }), 'bottom-right');
      m.on('style.load', () => { ready = true; });
      /* six failures within half a minute, not six in a whole session */
      let errors: number[] = [];
      m.on('error', e => {
        console.warn(e.error);
        const now = Date.now();
        errors = [...errors.filter(t => now - t < 30000), now];
        if (errors.length === 6) app.notify('Parts of the map could not load. Check your connection.');
      });

      const under = ({ x, y }: { x: number; y: number }, r: number) =>
        m!.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: CLICKABLE.filter(id => m!.getLayer(id)) });
      const near = (at: { x: number; y: number }, r: number) =>
        under(at, r).sort((a, b) => CLICKABLE.indexOf(a.layer.id) - CLICKABLE.indexOf(b.layer.id))[0];
      m.on('click', e => {
        const f = near(e.point, matchMedia('(pointer:coarse)').matches ? 14 : 5);
        if (!f) return;
        if (f.properties.owner) showPopup(f, f.geometry.type === 'Point' ? f.geometry.coordinates as [number, number] : [e.lngLat.lng, e.lngLat.lat]);
        else app.open(app.find(f.properties.id));
      });
      /* skip hit-testing during pan/zoom; throttle idle hover to one query per frame */
      let at: { x: number; y: number } | null = null;
      let lastQ: { x: number; y: number } | null = null;
      m.on('mousemove', e => {
        if (m!.isMoving() || e.originalEvent.buttons !== 0) return;
        if (lastQ && Math.hypot(e.point.x - lastQ.x, e.point.y - lastQ.y) < 2) return;
        const waiting = at;
        at = e.point;
        if (!waiting) frame = requestAnimationFrame(() => {
          if (gone || !at || m!.isMoving()) { at = null; return; }
          lastQ = at;
          const hit = near(at, 3);
          m!.getCanvas().style.cursor = hit ? 'pointer' : '';
          const water = hit && !hit.properties.owner ? app.find(hit.properties.id) : null;
          setHover(water ?? app.hovered);
          at = null;
        });
      });
      m.on('mouseout', () => { lastQ = null; setHover(app.hovered); });
      map = m;
    }).catch(e => {
      if (gone) return;
      console.error(e);
      try { m?.remove(); } catch {}
      m = undefined; /* so that leaving does not remove it again */
      host.replaceChildren();
      host.classList.remove('maplibregl-map');
      failed = true;
    });
    return () => { gone = true; cancelAnimationFrame(frame); popup?.remove(); m?.remove(); removeProtocol('pmtiles'); };
  });

  let shownBase = app.base;
  const applied = new Map<string, string>();
  $effect(() => {
    const id = app.base;
    if (!map || id === shownBase) return;
    shownBase = id;
    loadBase(id).then(({ style, ok }) => {
      if (gone || shownBase !== id) return; /* another was picked meanwhile */
      if (!ok) app.notify('That background map could not load. Try another one under Map.');
      hoverTarget = null;
      ready = false; /* until style.load, so that changes made meanwhile are applied then */
      applied.clear();
      const currentIndex = untrack(() => app.index);
      populatedIndex = currentIndex;
      map!.setStyle(compose(style, id, untrack(() => view), currentIndex), { diff: false });
    });
  });
  $effect(() => {
    const filters = viewFilters(view);
    if (!map || !ready) return;
    /* each filter goes to the map worker only when it has changed */
    for (const [id, f] of Object.entries(filters)) {
      const text = JSON.stringify(f);
      if (applied.get(id) !== text && map.getLayer(id)) { applied.set(id, text); map.setFilter(id, f); }
    }
  });
  $effect(() => {
    const index = app.index;
    if (map && ready && index && index !== populatedIndex) {
      populatedIndex = index;
      (map.getSource('atlas-lakePoints') as GeoJSONSource | undefined)?.setData(lakePoints(index));
    }
  });
  $effect(() => { setHover(app.hovered); });
  /* a popup about one water does not outlive a change of water */
  $effect(() => { app.selected; popup?.remove(); });
  $effect(() => {
    const t = app.target;
    if (!map || !t) return;
    const seq = ++flySeq;
    const [w, s, e, n] = t.box;
    const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    /* after the sheet has been drawn and measured */
    tick().then(() => {
      if (gone || seq !== flySeq || !map) return;
      const cur = map.getCenter();
      const dist = Math.hypot((w + e) / 2 - cur.lng, (s + n) / 2 - cur.lat);
      const duration = reduced ? 0 : dist < 0.35 ? 650 : 850;
      map.fitBounds([[w, s], [e, n]], { padding: padding(), maxZoom: t.maxZoom, duration, easing: x => 1 - (1 - x) ** 3 });
    });
  });
</script>

<div id="map" bind:this={host} role="region" aria-label="Map of Maine lakes and rivers"></div>
{#if failed}
  <p class="nomap" role="alert">The map could not start in this browser. The lists and details still work.</p>
{/if}

<style>
  /* near the top, clear of the search box and the sheet on phones */
  .nomap{position:absolute;z-index:3;top:80px;left:12px;right:12px;max-width:360px;margin:0 auto;padding:12px 16px;border:1px solid var(--line-strong);border-radius:var(--radius);background:var(--page);text-align:center}
</style>
