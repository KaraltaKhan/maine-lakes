<script lang="ts">
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import { addProtocol, GeolocateControl, type GeoJSONSource, Map as GlMap, Marker, Popup, removeProtocol, setWorkerUrl, type MapGeoJSONFeature, type StyleSpecification, type VectorTileSource } from 'maplibre-gl';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
  import { Protocol } from 'pmtiles';
  import north from '../assets/north.svg';
  import { app } from '../lib/app.svelte';
  import { CATEGORIES, dataUrl, isLake, sizeOf, type Index, type Water } from '../lib/data';
  import { sideways } from '../lib/layout';
  import { CLICKABLE, compose, drawIcon, lakePoints, loadBase, MARK, viewFilters, type Base, type View } from '../lib/style';

  import Icon from './ui/Icon.svelte';

  let { children, onclear }: { children?: Snippet; onclear: () => void } = $props();
  let hint = $state.raw<{ x: number; y: number; name: string; sub: string } | null>(null);
  let bar = $state({ width: 0, text: '' }), atMax = $state(false), atMin = $state(false);
  let locate: GeolocateControl | undefined;
  let host: HTMLDivElement;
  let map = $state.raw<GlMap | null>(null);
  let ready = $state(false);
  let failed = $state(false);
  let atlasDown = $state(false);
  let popup: Popup | null = null;
  let popupOf: { kind: 'sites' | 'dams' | 'sections'; owner: string } | null = null;
  const protocol = new Protocol();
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

  /* keep where we fly to clear of the details */
  function padding() {
    const { clientWidth: x, clientHeight: y } = host, d = document.getElementById('drawer'), aside = sideways();
    const edge = app.mobile ? 28 : 45;
    return { left: edge, top: Math.min(edge, y * 0.2), right: Math.min(edge + (d && aside ? d.offsetWidth : 0), x * 0.7), bottom: Math.min(edge + (d && !aside ? d.offsetHeight : 0), y * 0.75) };
  }
  /* the original's first view: Moosehead Lake in the middle */
  function start() {
    const x = host.clientWidth, y = host.clientHeight;
    const k = app.mobile ? Math.min(1.5, x / 314, y / 350) : Math.max(0.92, Math.min(x / 515, y / 443, 2.35));
    return { center: [-69.575, 45.67] as [number, number], zoom: 8 + Math.log2(k) };
  }
  const SCALE: [miles: number, text: string][] = [
    ...[200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.25, 0.1].map((v): [number, string] => [v, v + ' mi']),
    ...[500, 200, 100, 50, 20, 10].map((v): [number, string] => [v / 5280, v + ' ft'])];
  function measure(m: GlMap) {
    const y = m.getContainer().clientHeight / 2, miles = m.unproject([0, y]).distanceTo(m.unproject([100, y])) / 1609.344;
    const [unit, text] = SCALE.find(([v]) => v < miles) ?? SCALE[SCALE.length - 1];
    bar = { width: Math.min(100, Math.round(unit * 100 / miles)), text };
    atMax = m.getZoom() >= m.getMaxZoom() - 0.01; atMin = m.getZoom() <= m.getMinZoom() + 0.01;
  }
  async function fullscreen() {
    app.full = !app.full;
    try { if (app.full) await document.getElementById('app')!.requestFullscreen?.(); else if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* the map still fills the page */ }
  }
  /* what the pointer is on, in a small card beside it */
  function describe(f: MapGeoJSONFeature | undefined, w: Water | null, p: { x: number; y: number }) {
    if (!f) { hint = null; return; }
    const q = f.properties as Record<string, string>;
    hint = { x: Math.min(p.x + 15, host.clientWidth - 285), y: Math.min(p.y + 16, host.clientHeight - 70),
      name: q.owner ? q.title : w?.name ?? '', sub: q.owner ? q.water : w ? [sizeOf(w), isLake(w) ? CATEGORIES[w.cat].name : 'River or stream'].filter(Boolean).join(' · ') : '' };
    if (!hint.name) hint = null;
  }

  function showPopup(f: MapGeoJSONFeature, at: [number, number]) {
    const p = f.properties as Record<string, string>;
    const el = document.createElement('div');
    const add = (tag: string, text: string, cls = '') => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; el.appendChild(n); return n; };
    add('h3', p.title); add('p', p.water); if (p.text) add('p', p.text);
    if (f.layer.id === 'atlas-dams') add('p', 'The dam survey can include dams that have since been removed.', 'sub');
    const b = add('button', 'Open details', 'primary wide');
    b.onclick = () => { popup?.remove(); app.open(app.find(p.owner)); };
    popup?.remove();
    popupOf = { kind: f.layer.id.split('-')[1] as 'sites', owner: p.owner };
    popup = new Popup({ maxWidth: '280px' }).setLngLat(at).setDOMContent(el).addTo(map!);
  }

  /* a new control each time: removing the old one is the way to clear its location dot */
  function addLocate(m: GlMap) {
    if (locate) m.removeControl(locate);
    locate = new GeolocateControl({ positionOptions: { enableHighAccuracy: true, timeout: 10000 }, fitBoundsOptions: { maxZoom: 12 } });
    locate.on('geolocate', e => { app.located = [e.coords.longitude, e.coords.latitude]; });
    locate.on('outofmaxbounds', () => { app.notify('Your location is outside this map of Maine.'); });
    locate.on('error', () => { app.notify('Your location is not available. Allow location access for this site, then try again.'); });
    m.addControl(locate); /* pressed through our own button */
  }
  function setBase(style: StyleSpecification, id: typeof app.base) {
    hoverTarget = null;
    ready = false; /* until style.load, so that changes made meanwhile are applied then */
    atlasDown = false;
    applied.clear();
    const currentIndex = untrack(() => app.index);
    populatedIndex = currentIndex;
    map!.setStyle(compose(style, id, untrack(() => view), currentIndex), { diff: false });
  }
  /* roads that are still on their way are added when they arrive */
  function follow(got: Base, id: typeof app.base, failure: string) {
    if (got.later) got.later.then(next => {
      if (gone || !map || shownBase !== id) return;
      setBase(next.style, id);
      if (!next.ok) app.notify(failure);
    });
    else if (!got.ok) app.notify(failure);
  }
  const atlasUrl = () => dataUrl('atlas.pmtiles');
  function retryAtlas() {
    atlasDown = false;
    (map?.getSource('atlas') as VectorTileSource | undefined)?.setUrl('pmtiles://' + atlasUrl());
  }

  onMount(() => {
    let frame = 0, m: GlMap | undefined;
    gone = false;
    addProtocol('pmtiles', protocol.tile);
    setWorkerUrl(new URL(workerUrl, document.baseURI).href);
    const first = app.base;
    loadBase(first).then(got => {
      const { style } = got;
      if (gone) return;
      shownBase = first; /* if another was picked meanwhile, the effect below loads it */
      const startIndex = untrack(() => app.index);
      populatedIndex = startIndex;
      m = new GlMap({
        container: host, style: compose(style, first, untrack(() => view), startIndex), hash: true, ...start(),
        maxBounds: [-76, 39.5, -62.5, 50], minZoom: 5.5, maxZoom: 18, attributionControl: false,
        dragRotate: false, pitchWithRotate: false, touchPitch: false,
        canvasContextAttributes: { antialias: false, powerPreference: 'high-performance' },
        fadeDuration: 150, pixelRatio: Math.min(devicePixelRatio, 2), maxTileCacheZoomLevels: 8, cancelPendingTileRequestsWhileZooming: true,
      });
      m.touchZoomRotate.disableRotation(); m.keyboard.disableRotation();
      addLocate(m);
      m.setMissingStyleImageResolver(id => { const icon = drawIcon(id); if (icon && !m!.hasImage(id)) m!.addImage(id, icon, { pixelRatio: 2 }); });
      m.on('move', () => measure(m!)); m.on('resize', () => measure(m!)); measure(m);
      m.on('movestart', () => { hint = null; });
      m.on('style.load', () => { ready = true; });
      /* six failures within half a minute, not six in a whole session */
      let errors: number[] = [];
      m.on('error', e => {
        console.warn(e.error);
        /* an error from the water source itself, not from one tile of it */
        const from = e as { sourceId?: string; tile?: unknown };
        if (from.sourceId === 'atlas' && !from.tile) {
          atlasDown = true;
          protocol.tiles.delete(atlasUrl()); /* it remembers a failed header, so the next try needs a new one */
        }
        const now = Date.now();
        errors = [...errors.filter(t => now - t < 30000), now];
        if (errors.length === 6) app.notify('Parts of the map could not load. Check your connection.');
      });

      m.on('sourcedata', e => { if (e.sourceId === 'atlas' && e.sourceDataType === 'metadata') atlasDown = false; });

      const under = ({ x, y }: { x: number; y: number }, r: number) =>
        m!.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: CLICKABLE.filter(id => m!.getLayer(id)) });
      const near = (at: { x: number; y: number }, r: number) =>
        under(at, r).sort((a, b) => CLICKABLE.indexOf(a.layer.id) - CLICKABLE.indexOf(b.layer.id))[0];
      m.on('click', e => {
        if ((e.originalEvent.target as Element).closest?.('.maplibregl-marker')) return;
        const f = near(e.point, matchMedia('(pointer:coarse)').matches ? 14 : 5);
        hint = null;
        if (!f) { if (app.selected) app.close(); else if (app.mobile) app.panelOpen = false; return; }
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
          describe(hit, water, at);
          at = null;
        });
      });
      m.on('mouseout', () => { lastQ = null; hint = null; setHover(app.hovered); });
      map = m;
      follow(got, first, 'Roads could not load. Lakes, rivers and all the data still work.');
    }).catch(e => {
      if (gone) return;
      console.error(e);
      try { m?.remove(); } catch {}
      m = undefined; /* so that leaving does not remove it again */
      host.replaceChildren();
      host.classList.remove('maplibregl-map');
      failed = true;
      app.mapOk = false;
    });
    return () => { gone = true; cancelAnimationFrame(frame); popup?.remove(); m?.remove(); removeProtocol('pmtiles'); };
  });

  let shownBase = app.base;
  const applied = new Map<string, string>();
  $effect(() => {
    const id = app.base;
    if (!map || id === shownBase) return;
    shownBase = id;
    loadBase(id).then(got => {
      if (gone || shownBase !== id) return; /* another was picked meanwhile */
      setBase(got.style, id);
      follow(got, id, 'Roads could not load for this map style.');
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
  /* nor does it outlive its marker */
  $effect(() => {
    const v = view;
    if (!popup || !popupOf) return;
    const { kind, owner } = popupOf, shown = owner.startsWith('MS') ? v.rivers : v.lakes;
    if (!v.marks[kind] || (owner !== v.selected && Array.isArray(shown) && !shown.includes(owner))) popup.remove();
  });
  /* the launch, dam or section asked for, whether or not its layer is on */
  $effect(() => {
    const p = app.point;
    if (!map || !p) return;
    const pin = new Marker({ color: MARK[`${p.kind}s`] }).setLngLat(p.ll).addTo(map);
    const name = new Popup({ anchor: 'bottom', offset: 40, className: 'pinname', closeButton: false, closeOnClick: false, focusAfterOpen: false })
      .setLngLat(p.ll).setText(p.title).addTo(map);
    return () => { pin.remove(); name.remove(); };
  });
  let resetsSeen = app.resets;
  $effect(() => {
    if (!map || app.resets === resetsSeen) return;
    resetsSeen = app.resets;
    addLocate(map);
  });
  $effect(() => {
    const t = app.target;
    app.resets; /* Reset flies home again even when the target is still the start */
    if (!map || !t) return;
    const seq = ++flySeq;
    const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    /* after the sheet has been drawn and measured */
    tick().then(() => {
      if (gone || seq !== flySeq || !map) return;
      if (t === 'start') { map.easeTo({ ...start(), duration: reduced ? 0 : 580 }); return; }
      const [w, s, e, n] = t.box, cur = map.getCenter();
      const dist = Math.hypot((w + e) / 2 - cur.lng, (s + n) / 2 - cur.lat);
      const duration = reduced ? 0 : dist < 0.35 ? 650 : 850;
      map.fitBounds([[w, s], [e, n]], { padding: padding(), maxZoom: t.maxZoom, duration, easing: x => 1 - (1 - x) ** 3 });
    });
  });
</script>

<section id="map" aria-label="Fishing map">
  <div id="chart" bind:this={host} role="region" aria-label="Map of Maine waters. Use the arrow keys to move and plus or minus to zoom, or select a water from Explore."></div>
  {#if failed}<p class="nomap" role="alert">The map could not start in this browser. The lists and details still work.</p>{/if}
  {#if atlasDown}<div class="nomap" role="alert"><p>Lake and river shapes could not load.</p><button class="primary" onclick={retryAtlas}>Try again</button></div>{/if}
  <button id="collapse" class="float" aria-label={app.panelOpen ? 'Collapse sidebar' : 'Open sidebar'} onclick={() => app.panelOpen = !app.panelOpen}><Icon name={app.panelOpen ? 'ChevronLeft' : 'ChevronRight'} /></button>
  <div id="maptop">{#if !failed}<button class="float fit" title="Zoom to matches" aria-label="Zoom to matches" disabled={!app.matches.lakes.length && !app.matches.rivers.length} onclick={() => app.zoomToMatches()}><Icon name="Scan" /><span>Zoom to matches</span></button>{/if}
    <div id="chips">{#if app.query.trim()}<button aria-label="Remove search {app.query}" onclick={onclear}>“{app.query.trim()}”<Icon name="X" size={15} /></button>{/if}{#each app.active as t (t.label)}<button aria-label="Remove {t.label}" onclick={t.off}>{t.label}<Icon name="X" size={15} /></button>{/each}</div></div>
  {#if !failed}<div class="tools">
    <img src={north} alt="North" class="north">
    <div class="float zoom"><button title="Zoom in" aria-label="Zoom in" disabled={atMax} onclick={() => map?.zoomIn()}><Icon name="Plus" /></button><button title="Zoom out" aria-label="Zoom out" disabled={atMin} onclick={() => map?.zoomOut()}><Icon name="Minus" /></button></div>
    <button class="float" aria-label="My location" title="My location" onclick={() => { if (!locate?.trigger()) app.notify('Your location is not available.'); }}><Icon name="LocateFixed" /></button>
    <button class="float" aria-label={app.full ? 'Leave full screen' : 'Full screen map'} title={app.full ? 'Leave full screen' : 'Full screen map'} onclick={fullscreen}><Icon name={app.full ? 'Minimize' : 'Maximize'} /></button>
  </div>{/if}
  {#if !failed}<div id="legend" class={['float', !app.legendOpen && 'small']}><button aria-expanded={app.legendOpen} onclick={() => app.legendOpen = !app.legendOpen}>{#if app.legendOpen}Fishery type<Icon name="ChevronDown" size={16} />{:else}<Icon name="Layers" size={17} />Legend<Icon name="ChevronUp" size={16} />{/if}</button>
    {#if app.legendOpen}<div class="legendrows">{#each Object.entries(CATEGORIES) as [k, t]}{#if !app.filters.off.includes(k as 'cold')}<div><span class="dot" style:--color={t.color}></span>{t.name}</div>{/if}{/each}{#if !app.filters.off.includes('rivers')}<div><span class="dot river" style:--color="var(--river)"></span>Rivers &amp; streams</div>{/if}</div>{/if}</div>
  <div class="scale" style:width="{bar.width}px"><span>{bar.text}</span></div>
  <button class="credits" onclick={() => app.dialog = 'about'}><Icon name="Info" size={14} />{app.base === 'satellite' ? 'USGS · © OpenStreetMap' : '© OpenStreetMap'} · Map credits</button>{/if}
  {#if hint}<div id="hint" style:left="{hint.x}px" style:top="{hint.y}px">{hint.name}<small>{hint.sub}</small></div>{/if}
  {@render children?.()}
</section>
