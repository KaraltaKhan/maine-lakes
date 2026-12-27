/* Builds the whole MapLibre style: a quiet basemap underneath, our layers on top.
   Order, bottom to top: ground, basemap lines, waters, marks, basemap names, our names. */
import type { Feature, FeatureCollection, Position } from 'geojson';
import type { ExpressionSpecification, FilterSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import type { BaseId } from './app.svelte';
import { CATEGORIES, dataUrl, type Index } from './data';

const DATA_BY = 'Data: Maine DEP / MDIFW / DMR / MaineGeoLibrary';
const OFM = 'https://tiles.openfreemap.org/';
const SPOT = '#E4502E', DAM = '#7A2E4D', INK = '#14303B';

/* Two looks: dark ink on pale ground, and pale ink on dark ground. "out" is land outside Maine. */
const LIGHT = {
  out: '#E3E7E4', land: '#F8F8F3', wood: '#EAF0E3', sea: '#CBDDE6', road: '#DDD8CC', building: '#E6E3DA', brook: '#B9D3DF',
  edge: '#8FA39D', county: '#B4C2BC', countyName: '#73877F', place: '#5C6A70', region: '#8E9B99',
  ink: '#12303D', halo: '#FFFFFF', river: '#3B85AB', brisk: '#6CA6C2', minor: '#9BC2D3', riverHover: '#164B68', riverName: '#22617F',
  fill: { cold: '#1E56B0', warm: '#E3A712', mixed: '#1E7A5A', none: '#5F6E7C' }, stroke: { cold: '#133A7A', warm: '#9E7006', mixed: '#11523B', none: '#3D4B56' },
};
const DARK: typeof LIGHT = {
  out: '#10191E', land: '#1B292F', wood: '#1D2F31', sea: '#0B1318', road: '#31424A', building: '#26363D', brook: '#2B4B5A',
  edge: '#56707A', county: '#374A52', countyName: '#8AA0A8', place: '#A3B1B7', region: '#5F737C',
  ink: '#F2F7F8', halo: '#0B161B', river: '#5FA9CC', brisk: '#4385A3', minor: '#35607A', riverHover: '#BFE6F7', riverName: '#A5D6EC',
  /* the same hues, lifted so that they carry on a dark ground */
  fill: { cold: '#4D8DEB', warm: '#EDB733', mixed: '#37A67E', none: '#8494A1' }, stroke: { cold: '#8DB8F7', warm: '#F7D683', mixed: '#7FD0B1', none: '#B4C0C9' },
};
type Look = typeof LIGHT;
export const lookFor = (id: BaseId): Look => id === 'dark' || id === 'satellite' ? DARK : LIGHT;

/* Map names are drawn in the app's own typeface: with no glyphs URL, MapLibre draws them from the page's fonts,
   and reads weight and slant from the first name. "Atlas Label" is declared in atlas.css. */
const font = (weight: string) => ({ 'text-font': [weight, 'Atlas Label'] });

const usgs = (service: string, paint: object): StyleSpecification => ({
  version: 8,
  sources: { usgs: { type: 'raster', tiles: [`https://basemap.nationalmap.gov/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`],
    tileSize: 256, maxzoom: 16, attribution: 'USGS The National Map' } },
  layers: [{ id: 'usgs', type: 'raster', source: 'usgs', paint: { 'raster-fade-duration': 150, ...paint } }],
});
const blank = (c: Look): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': c.out } }] });

/* The state outline and the borders between counties, both made from the county outlines:
   a stretch that belongs to one county is the edge of Maine, one that belongs to two is a border. */
interface Maine { rings: Position[][]; borders: Position[][] }
let maine: Maine | null = null;
export function dissolve(outlines: Position[][]): Maine {
  const seen = new Map<string, { ends: [Position, Position]; n: number }>();
  for (const o of outlines) for (let i = 1; i < o.length; i++) {
    const a = String(o[i - 1]), b = String(o[i]);
    if (a === b) continue;
    const key = a < b ? a + '|' + b : b + '|' + a, e = seen.get(key);
    if (e) e.n++; else seen.set(key, { ends: [o[i - 1], o[i]], n: 1 });
  }
  const chain = (parts: [Position, Position][]) => {
    const at = new Map<string, number[]>(), used = new Set<number>(), out: Position[][] = [];
    parts.forEach((p, i) => p.forEach(q => { const k = String(q); at.set(k, [...(at.get(k) ?? []), i]); }));
    const next = (p: Position) => at.get(String(p))?.find(i => !used.has(i));
    /* start at loose ends first, so that open lines come out whole */
    const order = parts.map((p, i) => i).sort((i, j) =>
      Math.min(...parts[i].map(q => at.get(String(q))!.length)) - Math.min(...parts[j].map(q => at.get(String(q))!.length)));
    for (const i of order) {
      if (used.has(i)) continue;
      used.add(i);
      const [p, q] = parts[i], line = at.get(String(p))!.length === 1 ? [p, q] : at.get(String(q))!.length === 1 ? [q, p] : [p, q];
      for (let j = next(line.at(-1)!); j !== undefined; j = next(line.at(-1)!)) {
        used.add(j);
        const [a, b] = parts[j];
        line.push(String(a) === String(line.at(-1)) ? b : a);
      }
      out.push(line);
    }
    return out;
  };
  const all = [...seen.values()], borders = chain(all.filter(e => e.n > 1).map(e => e.ends)), rings: Position[][] = [];
  /* where a ring touches itself, cut it into two */
  for (const walk of chain(all.filter(e => e.n === 1).map(e => e.ends))) {
    const line: Position[] = [];
    for (const p of walk) {
      const i = line.findIndex(q => String(q) === String(p));
      if (i >= 0) rings.push([...line.splice(i), p]);
      line.push(p);
    }
  }
  /* two counties do not always agree on the points of their border: such a sliver is a border, not the edge of Maine */
  const thin = (r: Position[]) => {
    let area = 0, length = 0;
    for (let i = 1; i < r.length; i++) { area += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]; length += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); }
    return Math.abs(area) / length < 0.01;
  };
  return { rings: rings.filter(r => !thin(r)), borders: [...borders, ...rings.filter(thin)] };
}
async function loadMaine() {
  if (maine) return;
  try {
    const r = await fetch(dataUrl('counties.geojson'));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    maine = dissolve(((await r.json()) as FeatureCollection).features.map(f => (f.geometry as { coordinates: Position[] }).coordinates));
  } catch (e) { console.warn('state outline not loaded', e); }
}

export const BASES: Record<BaseId, string> = { field: 'Field', topo: 'Topo', street: 'Street', satellite: 'Satellite', dark: 'Dark' };

/* Our own basemap for Field and Dark: only what helps to find a water. */
function ground(c: Look, tiles: SourceSpecification): StyleSpecification {
  const layer = (id: string, type: string, from: string, minzoom: number, filter: unknown, paint: object, layout: object = {}) =>
    ({ id, type, source: 'osm', 'source-layer': from, minzoom, ...(filter ? { filter } : {}), paint, layout }) as LayerSpecification;
  const kind = (...names: string[]) => ['match', ['get', 'class'], names, true, false];
  const grow = (...stops: number[]) => ['interpolate', ['exponential', 1.4], ['zoom'], ...stops];
  const round = { 'line-cap': 'round', 'line-join': 'round' };
  const inMaine = maine ? ['within', { type: 'Polygon', coordinates: maine.rings }] : true;
  const roads = (bridge: boolean) => ([
    ['minor', 12, ['minor', 'service', 'track'], [12, 0.5, 14, 1.6, 18, 9]],
    ['mid', 9, ['secondary', 'tertiary'], [9, 0.5, 12, 1.4, 14, 3, 18, 14]],
    ['major', 7, ['motorway', 'trunk', 'primary'], [7, 0.6, 10, 1.4, 14, 4.5, 18, 18]],
  ] as const).map(([id, zoom, names, w]) => layer(`${bridge ? 'bridge' : 'road'}-${id}`, 'line', 'transportation', bridge ? Math.max(zoom, 11) : zoom,
    bridge ? ['all', kind(...names), ['==', ['get', 'brunnel'], 'bridge']] : kind(...names),
    { 'line-color': c.road, 'line-width': grow(...w) }, bridge ? { 'line-join': 'round' } : round));
  const name = ['coalesce', ['get', 'name_en'], ['get', 'name']];
  const place = (id: string, minzoom: number, filter: unknown, size: number[], extra: object = {}) =>
    layer(id, 'symbol', 'place', minzoom, filter, { 'text-color': c.place, 'text-halo-color': c.land, 'text-halo-width': 1.4 },
      { ...font('Medium'), 'text-field': name, 'text-size': ['interpolate', ['linear'], ['zoom'], ...size], 'text-max-width': 8, 'text-padding': 6,
        'symbol-sort-key': ['coalesce', ['get', 'rank'], 99], ...extra });
  return {
    version: 8, sources: { osm: tiles },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': c.out } },
      layer('wood', 'fill', 'landcover', 9, kind('wood'),
        { 'fill-color': c.wood, 'fill-antialias': false, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0, 11, 0.9] }),
      ...roads(false),
      layer('water', 'fill', 'water', 0, ['!=', ['get', 'brunnel'], 'tunnel'], { 'fill-color': c.sea }),
      layer('waterway', 'line', 'waterway', 12, null, { 'line-color': c.brook, 'line-width': grow(12, 0.6, 18, 3) }),
      ...roads(true),
      layer('building', 'fill', 'building', 14, null, { 'fill-color': c.building }),
      { ...layer('region', 'symbol', 'place', 5, ['all', kind('state', 'province'), ['!=', ['get', 'name'], 'Maine']], { 'text-color': c.region },
        { ...font('Semibold'), 'text-field': name, 'text-transform': 'uppercase', 'text-letter-spacing': 0.18, 'text-size': 11.5, 'text-max-width': 7 }),
        maxzoom: 9 } as LayerSpecification,
      layer('road-name', 'symbol', 'transportation_name', 12, null, { 'text-color': c.place, 'text-halo-color': c.land, 'text-halo-width': 1.4 },
        { ...font('Medium'), 'symbol-placement': 'line', 'symbol-spacing': 400, 'text-field': name, 'text-size': 11, 'text-max-angle': 30 }),
      place('village', 11, ['all', kind('village'), inMaine], [11, 11, 14, 13]),
      place('town', 8, ['all', kind('town'), inMaine], [8, 11, 12, 13.5]),
      place('city', 6, ['all', kind('city'), inMaine], [6, 11.5, 12, 16]),
    ],
  };
}
/* Liberty, without what our own layers already say or an angler has no use for, in our typeface */
function street(style: StyleSpecification): StyleSpecification {
  const { glyphs: _, ...rest } = style;
  return { ...rest, layers: style.layers
    .filter(l => !(l.type === 'symbol' && /^(water|poi)/.test((l as { 'source-layer'?: string })['source-layer'] ?? ''))
      && l.type !== 'fill-extrusion' && !/hatching|one_way|pattern|airport/.test(l.id))
    .map(l => {
      if (l.id === 'water') return { ...l, paint: { 'fill-color': LIGHT.sea } } as LayerSpecification;
      if (/^waterway/.test(l.id)) return { ...l, paint: { ...l.paint, 'line-color': LIGHT.brook } } as LayerSpecification;
      if (l.id === 'label_other') l = { ...l, minzoom: 12 } as LayerSpecification; /* islands and hamlets */
      const was = (l.layout as { 'text-font'?: string[] } | undefined)?.['text-font'];
      return was
        ? { ...l, layout: { ...l.layout, ...font(/Bold/.test(String(was)) ? 'Bold' : /Italic/.test(String(was)) ? 'Medium Italic' : 'Medium') } } as LayerSpecification
        : l;
    }) };
}

const fetched = new Map<BaseId, StyleSpecification>();
/* Returns the basemap, or a plain background when it cannot load. */
export async function loadBase(id: BaseId): Promise<{ style: StyleSpecification; ok: boolean }> {
  const outline = loadMaine(), have = fetched.get(id);
  if (have) { await outline; return { style: have, ok: true }; }
  if (id === 'topo' || id === 'satellite') {
    await outline;
    return { style: id === 'topo'
      ? usgs('USGSTopo', { 'raster-saturation': -0.35, 'raster-brightness-min': 0.18 })
      : usgs('USGSImageryOnly', { 'raster-saturation': -0.15, 'raster-brightness-max': 0.88 }), ok: true };
  }
  try {
    const r = await fetch(OFM + (id === 'street' ? 'styles/liberty' : 'planet'));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const got = await r.json();
    await outline;
    const style = id === 'street' ? street(got)
      : ground(id === 'dark' ? DARK : LIGHT, { type: 'vector', tiles: got.tiles, minzoom: got.minzoom, maxzoom: got.maxzoom, attribution: got.attribution });
    if (maine) fetched.set(id, style);
    return { style, ok: true };
  } catch (e) { console.warn('basemap not loaded', e); return { style: blank(id === 'dark' ? DARK : LIGHT), ok: false }; }
}

export interface View {
  lakes: string[] | null; rivers: string[] | 'tier' | null; /* null means every one; 'tier' means just those with fishing information */
  few: boolean; county: string; selected: string;
  selectedInLakes?: boolean; selectedInRivers?: boolean;
  marks: { labels: boolean; sites: boolean; sections: boolean; dams: boolean };
}
type Expr = ExpressionSpecification | boolean;
const E = (x: unknown) => x as ExpressionSpecification;
const among = (key: string, ids: string[] | 'tier' | null): Expr =>
  ids === null ? true : ids === 'tier' ? E(['==', ['get', 'tier'], 1]) : ids.length ? E(['match', ['get', key], ids, true, false]) : false;

/* The filter of each of our layers for what is on show now. */
export function viewFilters(v: View): Record<string, FilterSpecification> {
  const me = E(['==', ['get', 'id'], v.selected]), mine = E(['==', ['get', 'owner'], v.selected]);
  const lake = among('id', v.lakes), river = among('id', v.rivers);
  /* the selected water shows even when filtered out; naming it only then keeps the long lists from being sent again on every click */
  const or = (list: string[] | 'tier' | null, e: Expr, alreadyIn = false) =>
    !v.selected || list === null || alreadyIn || (Array.isArray(list) && list.includes(v.selected)) ? e : E(['any', me, e]);
  /* bigger lakes first, smaller ones as you zoom in; a county or a short list of matches shows more */
  const k = v.few ? 0 : v.county ? 0.3 : 1;
  const sized = (a: number[]) =>
    E(['>=', ['get', 'acres'], ['step', ['zoom'], a[0] * k, 7, a[1] * k, 8, a[2] * k, 9, a[3] * k, 10, a[4] * k, 11, a[5] * k, 12, a[6] * k]]);
  /* a lake is drawn as itself; it gets a dot only while its outline is missing or too small to see */
  const undrawn = E(['any', ['==', ['get', 'shape'], 0], ['>', ['step', ['zoom'], 700, 7, 100, 8, 30, 9, 10, 10, 0], ['get', 'acres']]]);
  /* shapeless lakes appear alongside polygon lakes of the same size */
  const dotSized = E(['case', ['==', ['get', 'shape'], 0], sized([700, 100, 30, 10, 0, 0, 0]), sized([8000, 3000, 1200, 450, 150, 0, 0])]);
  /* the zooms at which the tiles first hold each river: keep in step with riverZoom in scripts/build-data.mjs */
  const mi = (n: number) => ['>=', ['get', 'mi'], n];
  const riverZoom: Expr = v.few ? true : E(['>=', ['zoom'], ['case', ['==', ['get', 'tier'], 1], ['case', mi(40), 5, 7], mi(20), 8, mi(8), 9, mi(3), 10, 11]]);
  const owners = v.lakes === null && v.rivers === null ? true
    : E(['any', v.lakes === null ? ['!=', ['slice', ['get', 'owner'], 0, 2], 'MS'] : among('owner', v.lakes), among('owner', v.rivers)]);
  /* the selected water's own marks show at any zoom */
  const mark = (on: boolean, zoom: number) => {
    const near = E(['all', ['>=', ['zoom'], zoom], owners]);
    return E(['all', on, v.selected ? ['any', mine, near] : near]);
  };
  const riverShow = or(v.rivers, E(['all', river, riverZoom]), v.selectedInRivers);
  /* long rivers are named first */
  const named = v.few ? river : E(['all', river, ['>=', ['zoom'], ['case', mi(40), 8, mi(15), 9, mi(6), 10, mi(3), 11, 12]]]);
  const riverLabel = v.marks.labels ? or(v.rivers, named, v.selectedInRivers) : me;
  const riverPointLabel = v.marks.labels ? or(v.rivers, river, v.selectedInRivers) : me;
  return {
    'atlas-halo-lake-glow': me, 'atlas-halo-lake': me,
    'atlas-halo-river-glow': me, 'atlas-halo-river': me,
    'atlas-halo-dot': E(['all', undrawn, me]), 'atlas-halo-riverdot': me,
    'atlas-lake-fill': or(v.lakes, lake, v.selectedInLakes), 'atlas-lake-line': or(v.lakes, lake, v.selectedInLakes),
    'atlas-river-casing': riverShow, 'atlas-river': riverShow,
    'atlas-riverdot': or(v.rivers, E(['all', river, v.few || E(['>=', ['zoom'], 9])]), v.selectedInRivers),
    'atlas-river-label': riverLabel, 'atlas-river-point-label': riverPointLabel,
    'atlas-dot': E(['all', undrawn, or(v.lakes, E(['all', lake, dotSized]), v.selectedInLakes)]),
    'atlas-label': E(['all', v.marks.labels, ['!=', ['get', 'id'], v.selected], lake, sized([8000, 8000, 3000, 1200, 450, 150, 0])]), /* the selected one has its own */
    'atlas-label-selected': me,
    'atlas-sites': mark(v.marks.sites, 11), 'atlas-dams': mark(v.marks.dams, 10), 'atlas-sections': mark(v.marks.sections, 9),
    'atlas-county-selected-glow': E(['==', ['get', 'name'], v.county]),
    'atlas-county-selected': E(['==', ['get', 'name'], v.county]),
  } as Record<string, FilterSpecification>;
}

/* lake and river outlines come from atlas.pmtiles; these small layers load whole */
const POINT_SOURCES = ['riverPoints', 'sites', 'dams', 'sections', 'countyPoints'];
export const CLICKABLE = ['atlas-sites', 'atlas-dams', 'atlas-sections', 'atlas-dot', 'atlas-label', 'atlas-label-selected', 'atlas-riverdot',
  'atlas-river', 'atlas-river-label', 'atlas-river-point-label', 'atlas-lake-fill'];

/* made from the index, so that the same lakes are not downloaded twice */
export const lakePoints = (index: Index | null): FeatureCollection => ({
  type: 'FeatureCollection',
  features: (index?.lakes ?? []).map(l => ({ type: 'Feature', geometry: { type: 'Point', coordinates: l.ll },
    properties: { id: l.id, name: l.name, cat: l.cat, acres: l.size ?? 0, shape: l.box ? 1 : 0 } })),
});

export function compose(base: StyleSpecification, id: BaseId, v: View, index: Index | null = null): StyleSpecification {
  const c = lookFor(id);
  const own = id === 'field' || id === 'dark'; /* our own ground, or somebody else's picture that has to be calmed */
  const photo = id === 'topo' || id === 'satellite';
  const src = (name: string) => 'atlas-' + name;
  const zoomed = (...stops: unknown[]) => E(['interpolate', ['linear'], ['zoom'], ...stops]);
  const byCat = (colors: Record<string, string>) => E(['match', ['get', 'cat'], ...Object.keys(CATEGORIES).flatMap(k => [k, colors[k]]), colors.none]);
  const hovered = E(['boolean', ['feature-state', 'hover'], false]);
  /* hairlines on the state view, so that the lakes lead; real widths once you are close */
  const wide = (extra = 0, more: number | ExpressionSpecification = 0) =>
    zoomed(...[[5, 0.2], [7, 0.32], [9, 0.5], [12, 0.85], [16, 1.6]].flatMap(([z, k]) => [z, ['+', ['*', ['get', 'width'], k], extra, more]]));
  const lift = E(['case', hovered, 1.8, 0]);
  const round = { 'line-join': 'round', 'line-cap': 'round' } as const;
  const text = { 'text-color': c.ink, 'text-halo-color': c.halo, 'text-halo-width': own ? 1.5 : 1.9 };
  const line = (id: string, paint: object, more: object = {}): LayerSpecification =>
    ({ id, type: 'line', source: 'atlas', layout: round, paint, ...more } as LayerSpecification);
  const lakes = { 'source-layer': 'lakes' }, rivers = { 'source-layer': 'rivers' };
  const dot = (id: string, source: string, r: number | ExpressionSpecification, fill: string | ExpressionSpecification, stroke: string, w: number): LayerSpecification =>
    ({ id, type: 'circle', source: src(source), paint: { 'circle-radius': r, 'circle-color': fill, 'circle-stroke-color': stroke, 'circle-stroke-width': w } });
  const markR = zoomed(9, 3, 12, 4.5, 15, 6.5);

  const land: LayerSpecification[] = own
    ? [{ id: 'atlas-land', type: 'fill', source: src('maine'), filter: ['==', ['get', 'part'], 'in'], paint: { 'fill-color': c.land, 'fill-antialias': false } }]
    : [];
  const edges: LayerSpecification[] = [
    ...own ? [] : [{ id: 'atlas-outside', type: 'fill', source: src('maine'), filter: ['==', ['get', 'part'], 'out'],
      paint: { 'fill-color': c.out, 'fill-antialias': false, 'fill-opacity': zoomed(6, 0.75, 9, 0.6, 12, 0) } } as LayerSpecification],
    line('atlas-county', { 'line-color': own ? c.county : c.edge, 'line-width': zoomed(6, 0.6, 10, 1.2), 'line-opacity': own ? 1 : 0.6 },
      { source: src('maine'), filter: ['==', ['get', 'part'], 'border'] }),
    line('atlas-state', { 'line-color': c.edge, 'line-width': zoomed(6, 1.1, 10, 2) }, { source: src('maine'), filter: ['==', ['get', 'part'], 'edge'] }),
    line('atlas-county-selected-glow', { 'line-color': c.countyName, 'line-width': 7, 'line-opacity': 0.2 }, { source: src('counties') }),
    line('atlas-county-selected', { 'line-color': c.countyName, 'line-width': 2 }, { source: src('counties') }),
  ];
  const waters: LayerSpecification[] = [
    line('atlas-halo-river-glow', { 'line-color': SPOT, 'line-width': wide(12), 'line-opacity': 0.25 }, rivers),
    line('atlas-halo-river', { 'line-color': SPOT, 'line-width': wide(4.5) }, rivers),
    line('atlas-river-casing', { 'line-color': own ? c.land : c.halo, 'line-opacity': own ? 0.9 : 0.6, 'line-width': wide(2) }, { ...rivers, minzoom: 9 }),
    line('atlas-river', { 'line-color': E(['case', hovered, c.riverHover, ['==', ['get', 'tier'], 0], c.minor, ['>=', ['get', 'mi'], 30], c.river, c.brisk]),
      'line-width': wide(0, lift) }, rivers),
    line('atlas-halo-lake-glow', { 'line-color': SPOT, 'line-width': 14, 'line-opacity': 0.25 }, lakes),
    line('atlas-halo-lake', { 'line-color': SPOT, 'line-width': 5 }, lakes),
    { id: 'atlas-lake-fill', type: 'fill', source: 'atlas', ...lakes, paint: { 'fill-color': byCat(c.fill), 'fill-antialias': false,
      'fill-opacity': photo ? E(['case', hovered, 0.85, 0.6]) : zoomed(10, ['case', hovered, 0.8, 1], 13, ['case', hovered, 0.95, 0.82]) } },
    line('atlas-lake-line', { 'line-color': E(['case', hovered, c.ink, byCat(c.stroke)]),
      'line-width': zoomed(6, ['case', hovered, 2, 0.4], 10, ['case', hovered, 2.4, 0.8], 14, ['case', hovered, 3.2, 1.5]) }, lakes),
    dot('atlas-halo-riverdot', 'riverPoints', 9, SPOT, '#fff', 1.5),
    dot('atlas-riverdot', 'riverPoints', E(['case', hovered, 6.5, 4]), c.river, c.halo, 1.5),
    dot('atlas-halo-dot', 'lakePoints', 9, SPOT, '#fff', 1.5),
    dot('atlas-dot', 'lakePoints', zoomed(6, ['case', hovered, 5.5, 2.6], 10, ['case', hovered, 6.5, 4]), byCat(c.fill), c.halo, 1),
    dot('atlas-sections', 'sections', markR, '#fff', INK, 2), dot('atlas-dams', 'dams', markR, DAM, '#fff', 1.5), dot('atlas-sites', 'sites', markR, INK, '#fff', 1.5),
  ];

  /* a name sits on its lake once the lake is wide enough for it, and beside it before that */
  const acres = (n: number) => ['>=', ['get', 'acres'], n];
  const beside = ['literal', ['top', [0, 0.7], 'bottom', [0, -0.7], 'left', [0.8, 0], 'right', [-0.8, 0]]];
  const on = ['literal', ['center', [0, 0], 'top', [0, 0.7], 'bottom', [0, -0.7]]];
  const byRoom = (inside: unknown, outside: unknown) => E(['step', ['zoom'], outside,
    ...[[8, 40000], [9, 12000], [10, 4000], [11, 1200], [12, 350], [13, 90], [14, 20]]
      .flatMap(([z, n]) => [z, ['case', ['all', acres(n), ['==', ['get', 'shape'], 1]], inside, outside]])]);
  const lakeName = (id: string, weight: string, extra: number, paint: object, layout: object = {}): LayerSpecification => ({
    id, type: 'symbol', source: src('lakePoints'),
    layout: { ...font(weight), 'text-field': ['get', 'name'], 'text-variable-anchor-offset': byRoom(on, beside), 'text-letter-spacing': 0.015,
      'text-justify': 'auto', 'text-max-width': 7, 'text-line-height': 1.1, 'text-padding': 4,
      'text-size': zoomed(6, ['+', extra, ['case', acres(20000), 13.5, 12]], 10, ['+', extra, ['case', acres(4000), 15.5, acres(700), 13.5, 12]],
        14, ['+', extra, ['case', acres(700), 17, 14]]),
      'symbol-sort-key': ['-', 0, ['get', 'acres']], ...layout },
    paint: { ...text, 'text-color': byRoom('#FFFFFF', c.ink), 'text-halo-color': byRoom(byCat(LIGHT.stroke), c.halo), ...paint },
  } as LayerSpecification);
  const riverText = { ...text, 'text-color': c.riverName };
  const riverSize = zoomed(8, 11.5, 14, 14);
  const names: LayerSpecification[] = [
    { id: 'atlas-county-label', type: 'symbol', source: src('countyPoints'), minzoom: 6.8, maxzoom: 10,
      layout: { ...font('Semibold'), 'text-field': ['get', 'name'], 'text-transform': 'uppercase', 'text-letter-spacing': 0.14,
        'text-size': zoomed(7, 10, 10, 12.5), 'text-padding': 8 },
      paint: { ...text, 'text-color': own ? c.countyName : c.place, 'text-halo-color': own ? c.land : c.halo } },
    /* these rivers wind too much to carry a name along themselves, so it stands level on them */
    { id: 'atlas-river-label', type: 'symbol', source: 'atlas', ...rivers, minzoom: 7,
      layout: { ...font('Medium Italic'), 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-rotation-alignment': 'viewport', 'text-max-angle': 180,
        'text-field': ['get', 'name'], 'text-size': riverSize, 'text-max-width': 7, 'text-padding': 12, 'symbol-sort-key': ['-', 0, ['get', 'mi']] },
      paint: riverText },
    { id: 'atlas-river-point-label', type: 'symbol', source: src('riverPoints'), minzoom: 10,
      layout: { ...font('Medium Italic'), 'text-field': ['get', 'name'], 'text-size': riverSize, 'text-variable-anchor-offset': beside,
        'text-justify': 'auto', 'text-max-width': 8 } as never,
      paint: riverText },
    lakeName('atlas-label', 'Semibold', 0, {}),
    lakeName('atlas-label-selected', 'Bold', 1.5, { 'text-halo-width': 2.2 }, { 'text-allow-overlap': true }),
  ];

  const filters = viewFilters(v);
  for (const l of [...edges, ...waters, ...names]) if (filters[l.id] !== undefined) (l as { filter?: FilterSpecification }).filter = filters[l.id];
  const part = (name: string, geometry: Feature['geometry']): Feature => ({ type: 'Feature', properties: { part: name }, geometry });
  const world: Position[] = [[-100, 30], [-40, 30], [-40, 60], [-100, 60], [-100, 30]];
  const sources: Record<string, SourceSpecification> = {
    atlas: { type: 'vector', url: 'pmtiles://' + dataUrl('atlas.pmtiles'), attribution: DATA_BY, promoteId: { lakes: 'id', rivers: 'id' } },
    [src('maine')]: { type: 'geojson', maxzoom: 12, data: { type: 'FeatureCollection', features: maine ? [
      part('in', { type: 'Polygon', coordinates: maine.rings }), part('out', { type: 'Polygon', coordinates: [world, ...maine.rings] }),
      part('edge', { type: 'MultiLineString', coordinates: maine.rings }), part('border', { type: 'MultiLineString', coordinates: maine.borders }),
    ] : [] } },
    [src('lakePoints')]: { type: 'geojson', data: lakePoints(index), promoteId: 'id', maxzoom: 13, buffer: 32 },
    [src('counties')]: { type: 'geojson', data: dataUrl('counties.geojson'), maxzoom: 12 },
  };
  for (const s of POINT_SOURCES)
    sources[src(s)] = { type: 'geojson', data: dataUrl(s + '.geojson'), maxzoom: 13, buffer: 32, ...(s === 'riverPoints' ? { promoteId: 'id' } : {}) };

  /* where the sea is a layer of its own the borders run under it, which hides their stretch offshore */
  const under = base.layers.filter(l => l.type !== 'symbol'), over = base.layers.filter(l => l.type === 'symbol');
  const sea = under.findIndex(l => l.id === 'water'), at = sea < 0 ? under.length : sea;
  return { ...base, sources: { ...base.sources, ...sources },
    layers: [under[0], ...land, ...under.slice(1, at), ...edges, ...under.slice(at), ...waters, ...over, ...names] };
}
