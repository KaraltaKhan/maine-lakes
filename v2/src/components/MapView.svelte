<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { addProtocol, AttributionControl, FullscreenControl, GeolocateControl, Map as GlMap, NavigationControl, Popup, setWorkerUrl, type MapGeoJSONFeature } from 'maplibre-gl';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
  import { Protocol } from 'pmtiles';
  import { app, MAINE } from '../lib/app.svelte';
  import { CLICKABLE, compose, loadBase, viewFilters, type View } from '../lib/style';

  let { drawerHeight }: { drawerHeight: number } = $props();
  let host: HTMLDivElement;
  let map = $state.raw<GlMap | null>(null);
  let ready = $state(false);
  let popup: Popup | null = null;

  const view = $derived.by((): View => {
    const { lakes, rivers } = app.matches, loaded = app.index;
    return {
      lakes: !loaded || lakes.length === loaded.lakes.length ? null : lakes.map(l => l.id),
      rivers: !loaded || rivers.length === loaded.rivers.length ? null : rivers.map(r => r.id),
      few: !!loaded && lakes.length + rivers.length <= 150,
      county: app.filters.county, selected: app.selected?.id ?? '', marks: { ...app.marks },
    };
  });

  /* keep where we fly to clear of the panel, toolbar and drawer */
  function padding() {
    const { clientWidth: x, clientHeight: y } = host, m = app.mobile;
    return {
      left: Math.min(!m && app.section ? 344 : 24, x * 0.45), right: Math.min(72, x * 0.25),
      top: Math.min(m ? 72 : 24, y * 0.25), bottom: Math.min((app.selected ? drawerHeight : 0) + 24, y * 0.6),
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
    let gone = false, m: GlMap | undefined;
    addProtocol('pmtiles', new Protocol().tile);
    setWorkerUrl(new URL(workerUrl, document.baseURI).href);
    loadBase(app.base).then(({ style, ok }) => {
      if (gone) return;
      if (!ok) app.toast = 'The background map could not load. Lakes, rivers and all the data still work.';
      shownBase = app.base;
      const hadHash = !!location.hash;
      m = new GlMap({
        container: host, style: compose(style, app.base, untrack(() => view)), hash: true, bounds: MAINE,
        maxBounds: [-76, 39.5, -62.5, 50], minZoom: 5.5, maxZoom: 18, attributionControl: false,
        dragRotate: false, pitchWithRotate: false, touchPitch: false,
      });
      m.touchZoomRotate.disableRotation(); m.keyboard.disableRotation();
      if (!hadHash && !app.target) m.fitBounds(MAINE, { padding: padding(), animate: false });
      m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
      const locate = new GeolocateControl({ positionOptions: { enableHighAccuracy: true, timeout: 10000 }, fitBoundsOptions: { maxZoom: 12 } });
      locate.on('outofmaxbounds', () => { app.toast = 'Your location is outside this map of Maine.'; });
      locate.on('error', () => { app.toast = 'Your location is not available. Allow location access for this site, then try again.'; });
      m.addControl(locate, 'top-right');
      m.addControl(new FullscreenControl(), 'top-right');
      m.addControl(new AttributionControl({ compact: app.mobile }), 'bottom-right');
      m.on('style.load', () => { ready = true; });
      let errors = 0;
      m.on('error', e => { console.warn(e.error); if (++errors === 6) app.toast = 'Parts of the map could not load. Check your connection.'; });

      const near = ({ x, y }: { x: number; y: number }, r: number) => {
        const layers = CLICKABLE.filter(id => m!.getLayer(id));
        const hits = m!.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers });
        return hits.sort((a, b) => CLICKABLE.indexOf(a.layer.id) - CLICKABLE.indexOf(b.layer.id))[0];
      };
      m.on('click', e => {
        const f = near(e.point, matchMedia('(pointer:coarse)').matches ? 14 : 5);
        if (!f) return;
        if (f.properties.owner) showPopup(f, f.geometry.type === 'Point' ? f.geometry.coordinates as [number, number] : [e.lngLat.lng, e.lngLat.lat]);
        else app.open(app.find(f.properties.id));
      });
      m.on('mousemove', e => { m!.getCanvas().style.cursor = near(e.point, 3) ? 'pointer' : ''; });
      map = m;
    });
    return () => { gone = true; m?.remove(); };
  });

  let shownBase = app.base;
  $effect(() => {
    const id = app.base;
    if (!map || id === shownBase) return;
    shownBase = id;
    loadBase(id).then(({ style, ok }) => {
      if (shownBase !== id) return; /* another was picked meanwhile */
      if (!ok) app.toast = 'That background map could not load. Try another one under Layers.';
      map!.setStyle(compose(style, id, untrack(() => view)));
    });
  });
  $effect(() => {
    const filters = viewFilters(view);
    if (!map || !ready) return;
    for (const [id, f] of Object.entries(filters)) if (map.getLayer(id)) map.setFilter(id, f);
  });
  $effect(() => {
    const t = app.target;
    if (!map || !t) return;
    const [w, s, e, n] = t.box;
    untrack(() => map!.fitBounds([[w, s], [e, n]], { padding: padding(), maxZoom: t.maxZoom, duration: 900 }));
  });
</script>

<div id="map" bind:this={host} role="region" aria-label="Map of Maine lakes and rivers"></div>
