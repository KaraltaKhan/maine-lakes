<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { addProtocol, AttributionControl, FullscreenControl, GeolocateControl, type GeoJSONSource, Map as GlMap, NavigationControl, Popup, removeProtocol, setWorkerUrl, type MapGeoJSONFeature } from 'maplibre-gl';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
  import { Protocol } from 'pmtiles';
  import { app, MAINE } from '../lib/app.svelte';
  import { CLICKABLE, compose, lakePoints, loadBase, viewFilters, type View } from '../lib/style';

  let { drawerHeight }: { drawerHeight: number } = $props();
  let host: HTMLDivElement;
  let map = $state.raw<GlMap | null>(null);
  let ready = $state(false);
  let popup: Popup | null = null;

  const tiered = $derived(app.index?.rivers.filter(r => r.tier).length ?? 0);
  const view = $derived.by((): View => {
    const { lakes, rivers } = app.matches, loaded = app.index;
    return {
      lakes: !loaded || lakes.length === loaded.lakes.length ? null : lakes.map(l => l.id),
      rivers: !loaded || rivers.length === loaded.rivers.length ? null
        : rivers.length === tiered && rivers.every(r => r.tier) ? 'tier' : rivers.map(r => r.id),
      few: !!loaded && lakes.length + rivers.length <= 150,
      county: app.filters.county, selected: app.selected?.id ?? '', marks: { ...app.marks },
    };
  });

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
    const add = (tag: string, text: string) => { const n = document.createElement(tag); n.textContent = text; el.appendChild(n); return n; };
    add('b', p.title); add('p', p.water); if (p.text) add('p', p.text);
    const b = add('button', 'Open details'); b.className = 'linkbtn';
    b.onclick = () => { popup?.remove(); app.open(app.find(p.owner)); };
    popup?.remove();
    popup = new Popup({ maxWidth: '280px' }).setLngLat(at).setDOMContent(el).addTo(map!);
  }

  onMount(() => {
    let gone = false, frame = 0, m: GlMap | undefined;
    addProtocol('pmtiles', new Protocol().tile);
    setWorkerUrl(new URL(workerUrl, document.baseURI).href);
    loadBase(app.base).then(({ style, ok }) => {
      if (gone) return;
      if (!ok) app.toast = 'The background map could not load. Lakes, rivers and all the data still work.';
      shownBase = app.base;
      m = new GlMap({
        container: host, style: compose(style, app.base, untrack(() => view), untrack(() => app.index)), hash: true, bounds: MAINE, fitBoundsOptions: { padding: padding() },
        maxBounds: [-76, 39.5, -62.5, 50], minZoom: 5.5, maxZoom: 18, attributionControl: false,
        dragRotate: false, pitchWithRotate: false, touchPitch: false,
      });
      m.touchZoomRotate.disableRotation(); m.keyboard.disableRotation();
      m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
      const locate = new GeolocateControl({ positionOptions: { enableHighAccuracy: true, timeout: 10000 }, fitBoundsOptions: { maxZoom: 12 } });
      locate.on('outofmaxbounds', () => { app.toast = 'Your location is outside this map of Maine.'; });
      locate.on('error', () => { app.toast = 'Your location is not available. Allow location access for this site, then try again.'; });
      m.addControl(locate, 'top-right');
      m.addControl(new FullscreenControl(), 'top-right');
      m.addControl(new AttributionControl({ compact: true }), 'bottom-right');
      m.on('style.load', () => { ready = true; });
      /* six failures within half a minute, not six in a whole session */
      let errors: number[] = [];
      m.on('error', e => {
        console.warn(e.error);
        const now = Date.now();
        errors = [...errors.filter(t => now - t < 30000), now];
        if (errors.length === 6) app.toast = 'Parts of the map could not load. Check your connection.';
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
      /* once a frame is often enough for the cursor */
      let at: { x: number; y: number } | null = null;
      m.on('mousemove', e => {
        const waiting = at;
        at = e.point;
        if (!waiting) frame = requestAnimationFrame(() => { if (!gone && at) m!.getCanvas().style.cursor = under(at, 3).length ? 'pointer' : ''; at = null; });
      });
      map = m;
    });
    return () => { gone = true; cancelAnimationFrame(frame); m?.remove(); removeProtocol('pmtiles'); };
  });

  let shownBase = app.base;
  const applied = new Map<string, string>();
  $effect(() => {
    const id = app.base;
    if (!map || id === shownBase) return;
    shownBase = id;
    loadBase(id).then(({ style, ok }) => {
      if (shownBase !== id) return; /* another was picked meanwhile */
      if (!ok) app.toast = 'That background map could not load. Try another one under Map.';
      ready = false; /* until style.load, so that changes made meanwhile are applied then */
      applied.clear();
      map!.setStyle(compose(style, id, untrack(() => view), untrack(() => app.index)), { diff: false });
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
    if (map && ready && index) (map.getSource('atlas-lakePoints') as GeoJSONSource | undefined)?.setData(lakePoints(index));
  });
  /* a popup about one water does not outlive a change of water */
  $effect(() => { app.selected; popup?.remove(); });
  $effect(() => {
    const t = app.target;
    if (!map || !t) return;
    const [w, s, e, n] = t.box;
    /* after the sheet has been drawn and measured */
    tick().then(() => map!.fitBounds([[w, s], [e, n]], { padding: padding(), maxZoom: t.maxZoom, duration: 900 }));
  });
</script>

<div id="map" bind:this={host} role="region" aria-label="Map of Maine lakes and rivers"></div>
