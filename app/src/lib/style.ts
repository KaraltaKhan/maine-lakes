/* Builds the whole MapLibre style, to look like the original atlas: terrain or a USGS picture, roads, then our layers. */
import type { Feature, FeatureCollection, Position } from 'geojson';
import type { ExpressionSpecification, FilterSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import type { BaseId } from './app.svelte';
import far from '../assets/terrain-7.webp';
import near from '../assets/terrain-10.webp';
import mid from '../assets/terrain-9.webp';
import towns from '../assets/towns.geojson?url';
import { CATEGORIES, dataUrl, fetchWithin, type Index } from './data';

const OFM = 'https://tiles.openfreemap.org/';
const GOLD = '#ffc756', NAVY = '#143c50', PAPER = '#fffefa';
/* fill and outline of the round site markers */
export const MARK = { sites: '#15394d', dams: '#8e5722', sections: '#205c4a' };

/* One palette per basemap, as in the original atlas. "wash" is laid over the terrain inside Maine and "out" outside it. */
const FILL = { cold: '#62a7c9', warm: '#d7b45f', mixed: '#5f9d83', none: '#9baeb1' }, EDGE = { cold: '#2e7b9c', warm: '#a58030', mixed: '#2b7056', none: '#70878c' };
const LIGHTS = { cold: '#81c8e8', warm: '#edca75', mixed: '#89c9a7', none: '#b6c7c8' };
interface Look {
  dark?: boolean; bg: string; wash: string; washA: number; out: string; outA: number; edge: string; county: string; river: string; casing: string;
  interstate: [string, string]; us: [string, string]; state: [string, string]; /* roads: middle and sides */
  water: string; town: string; countyText: string; halo: string; sea: string; building: string;
  fill: typeof FILL; stroke: typeof FILL; fillA: number;
}
const LOOKS: Record<BaseId, Look> = {
  field: { bg: '#e9eddd', wash: '#f6f5ea', washA: 0.42, out: '#f1f1ea', outA: 0.4, edge: '#7f917b', county: '#8b9c86', river: '#4488ab', casing: 'rgba(255,254,242,.55)',
    interstate: ['#e2a76a', '#b98247'], us: ['#f8e9bd', '#c0b083'], state: ['#fffdf4', '#c8c5b2'],
    water: '#0f4767', town: '#38423c', countyText: '#73826f', halo: 'rgba(255,254,244,.92)', sea: '#bfdce3', building: '#dcdccb', fill: FILL, stroke: EDGE, fillA: 1 },
  topo: { bg: '#ece5d2', wash: '#f7f2e4', washA: 0, out: '#f3eee0', outA: 0.5, edge: '#8d8468', county: '#9a9274', river: '#3f83a6', casing: 'rgba(255,253,240,.55)',
    interstate: ['#dd9a5b', '#a8713c'], us: ['#f8e6b2', '#b8a16b'], state: ['#fffdf4', '#bdb397'],
    water: '#0f4767', town: '#403c30', countyText: '#7c7358', halo: 'rgba(255,252,239,.92)', sea: '#bfdce3', building: '#dcdccb', fill: FILL, stroke: EDGE, fillA: 0.8 },
  street: { bg: '#f1f1ed', wash: '#f4f4f0', washA: 0.8, out: '#ecece8', outA: 0.55, edge: '#94a09c', county: '#aab3af', river: '#5f9dbd', casing: 'rgba(255,255,255,0)',
    interstate: ['#f0b069', '#c98d4b'], us: ['#fbe3a0', '#cdb673'], state: ['#ffffff', '#c3c7c4'],
    water: '#13506f', town: '#2f3a3e', countyText: '#7f8a87', halo: 'rgba(255,255,255,.94)', sea: '#d3e3e9', building: '#e2e2dc', fill: FILL, stroke: EDGE, fillA: 1 },
  dark: { dark: true, bg: '#16262e', wash: '#17272f', washA: 0.62, out: '#0f1c23', outA: 0.55, edge: '#6d868a', county: '#5b7277', river: '#5ba0c2', casing: 'rgba(11,26,33,.5)',
    interstate: ['#b08a58', '#1a2930'], us: ['#7f7a66', '#1a2930'], state: ['#4f6168', '#1a2930'],
    water: '#b5e1f7', town: '#f2efe2', countyText: '#93a8a8', halo: 'rgba(12,26,33,.9)', sea: '#0e1b22', building: '#24363e', fill: LIGHTS, stroke: LIGHTS, fillA: 0.85 },
  satellite: { dark: true, bg: '#1c2b2b', wash: '#1c2b2b', washA: 0, out: '#0c1718', outA: 0.35, edge: '#f0f3e6', county: '#dfe8dc', river: '#8fd0ee', casing: 'rgba(6,20,26,.5)',
    interstate: ['#e9b571', '#2a2a22'], us: ['#e6dcb4', '#2a2a22'], state: ['#c9cbbd', '#2a2a22'],
    water: '#d8f2ff', town: '#ffffff', countyText: '#e6eee4', halo: 'rgba(7,21,28,.88)', sea: '#0c1718', building: '#24363e', fill: LIGHTS, stroke: LIGHTS, fillA: 0.65 },
};

/* Map names are drawn in the app's own typeface: with no glyphs URL, MapLibre draws them from the page's fonts,
   and reads weight and slant from the first name. "Atlas Label" is declared in atlas.css. */
const font = (weight: string) => ({ 'text-font': [weight, 'Atlas Label'] });

/* Pictures under everything else: shaded terrain for our own maps, USGS imagery for Satellite. */
const TERRAIN: [string, string, number, number, number, number][] = [ /* west, north, east, south */
  ['far', far, -84.375, 54.16243, -53.4375, 36.59789], ['mid', mid, -73.125, 48.45835, -65.39062, 41.50858], ['near', near, -71.36719, 46.80006, -67.85156, 44.59047]];
function picture(id: BaseId): StyleSpecification {
  const background: LayerSpecification = { id: 'background', type: 'background', paint: { 'background-color': LOOKS[id].bg } };
  if (id === 'satellite') {
    return { version: 8,
      sources: { usgs: { type: 'raster', tiles: [`https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 16 } },
      layers: [background, { id: 'usgs', type: 'raster', source: 'usgs', paint: { 'raster-fade-duration': 150 } }] };
  }
  const paint = { 'raster-fade-duration': 0, ...(id === 'dark' ? { 'raster-saturation': -0.6, 'raster-brightness-max': 0.6 } : {}) };
  return { version: 8,
    sources: Object.fromEntries(TERRAIN.map(([k, url, w, n, e, s]) => ['terrain-' + k, { type: 'image', url: new URL(url, document.baseURI).href, coordinates: [[w, n], [e, n], [e, s], [w, s]] }])),
    layers: [background, ...TERRAIN.map(([k]): LayerSpecification => ({ id: 'terrain-' + k, type: 'raster', source: 'terrain-' + k, paint }))] };
}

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
/* kept once loaded; a failure is not kept, so the next try asks again */
let counties: FeatureCollection | null = null, outlineRequest: Promise<void> | null = null;
function loadMaine(): Promise<void> {
  return outlineRequest ??= (async () => {
    const r = await fetchWithin(dataUrl('counties.geojson'), 20000);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const got = await r.json() as FeatureCollection;
    maine = dissolve(got.features.map(f => (f.geometry as { coordinates: Position[] }).coordinates));
    counties = got;
  })().catch(e => { outlineRequest = null; console.warn('state outline not loaded', e); });
}

export const BASES: Record<BaseId, string> = { field: 'Field', topo: 'Topo', street: 'Street', satellite: 'Satellite', dark: 'Dark' };

/* Roads, coast and buildings, drawn over the picture. */
function ground(id: BaseId, tiles: SourceSpecification): StyleSpecification {
  const c = LOOKS[id], under = picture(id), photo = id === 'satellite';
  const layer = (id: string, type: string, from: string, minzoom: number, filter: unknown, paint: object, layout: object = {}) =>
    ({ id, type, source: 'osm', 'source-layer': from, minzoom, ...(filter ? { filter } : {}), paint, layout }) as LayerSpecification;
  const kind = (...names: string[]) => ['match', ['get', 'class'], names, true, false];
  const width = (w: number, extra: number) => ['interpolate', ['exponential', 1.3], ['zoom'], 7, w * 0.35 + extra * 0.3, 8.2, w * 0.55 + extra * 0.6, 9.5, w * 1.1 + extra, 13, w * 1.5 + extra, 18, w * 5 + extra * 2];
  const kinds = [
    ['minor', 11.5, ['minor', 'service', 'track'], 0.9, c.state], ['state', 8.6, ['secondary', 'tertiary'], 1.4, c.state],
    ['us', 6, ['trunk', 'primary'], 2, c.us], ['interstate', 5, ['motorway'], 2.6, c.interstate],
  ] as const;
  const round = { 'line-cap': 'round', 'line-join': 'round' };
  /* far out a road is one thin line in the darker color */
  const roads = [
    ...kinds.map(([n, z, names, w, color]) => layer('casing-' + n, 'line', 'transportation', Math.max(z, 8.2), kind(...names), { 'line-color': color[1], 'line-width': width(w, 1.1), 'line-opacity': photo ? 0.7 : 1 }, round)),
    ...kinds.map(([n, z, names, w, color]) => layer('road-' + n, 'line', 'transportation', z, kind(...names),
      { 'line-color': c.dark ? color[0] : ['step', ['zoom'], color[1], 8.2, color[0]], 'line-width': width(w, 0), 'line-opacity': ['step', ['zoom'], 0.6, 8.2, photo ? 0.7 : 1] }, round)),
  ];
  return { version: 8, sources: { ...under.sources, osm: tiles }, layers: [...under.layers,
    ...(photo ? [] : [layer('water', 'fill', 'water', 0, ['!=', ['get', 'brunnel'], 'tunnel'], { 'fill-color': c.sea })]),
    ...roads,
    ...(photo ? [] : [layer('building', 'fill', 'building', 14, null, { 'fill-color': c.building })]),
    layer('road-name', 'symbol', 'transportation_name', 12, null, { 'text-color': c.town, 'text-halo-color': c.halo, 'text-halo-width': 1.6 },
      { ...font('Semibold'), 'symbol-placement': 'line', 'symbol-spacing': 400, 'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']], 'text-size': 11, 'text-max-angle': 30 }),
  ] };
}

let roadRequest: Promise<SourceSpecification> | null = null;
function roadTiles(): Promise<SourceSpecification> {
  return roadRequest ??= (async (): Promise<SourceSpecification> => {
    const r = await fetchWithin(OFM + 'planet', 20000);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const got = await r.json();
    return { type: 'vector', tiles: got.tiles, minzoom: got.minzoom, maxzoom: got.maxzoom };
  })().catch(e => { roadRequest = null; throw e; });
}

export interface Base { style: StyleSpecification; ok: boolean; later?: Promise<Base> }
/* Returns the basemap, or just its picture when the roads cannot load. After `wait` ms the picture
   is returned at once, and `later` brings the whole basemap when it arrives. */
export async function loadBase(id: BaseId, wait = 4000): Promise<Base> {
  const plain = (): StyleSpecification => typeof document === 'undefined' ? { version: 8, sources: {}, layers: [] } : picture(id);
  const outline = loadMaine();
  const roads = roadTiles().then((tiles): Base => ({ style: ground(id, tiles), ok: true }),
    (e): Base => { console.warn('basemap not loaded', e); return { style: plain(), ok: false }; });
  const all = Promise.all([roads, outline]).then(([base]) => base);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const got = await Promise.race([all, new Promise<null>(done => { timer = setTimeout(done, wait, null); })]);
  clearTimeout(timer);
  return got ?? { style: plain(), ok: false, later: all };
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
    'atlas-halo-lake-glow': me, 'atlas-halo-lake': me, 'atlas-halo-lake-ink': me, 'atlas-halo-lake-gold': me,
    'atlas-halo-river-glow': me, 'atlas-halo-river': me, 'atlas-halo-river-ink': me, 'atlas-halo-river-gold': me,
    'atlas-halo-dot': E(['all', undrawn, me]), 'atlas-halo-riverdot': me,
    'atlas-lake-fill': or(v.lakes, lake, v.selectedInLakes), 'atlas-lake-line': or(v.lakes, lake, v.selectedInLakes),
    'atlas-river-casing': riverShow, 'atlas-river': riverShow,
    'atlas-riverdot': or(v.rivers, E(['all', river, v.few || E(['>=', ['zoom'], 9])]), v.selectedInRivers),
    'atlas-river-label': riverLabel, 'atlas-river-point-label': riverPointLabel,
    'atlas-dot': E(['all', undrawn, or(v.lakes, E(['all', lake, dotSized]), v.selectedInLakes)]),
    'atlas-label': E(['all', v.marks.labels, ['!=', ['get', 'id'], v.selected], lake, sized([8000, 8000, 3000, 1200, 450, 150, 0])]), /* the selected one has its own */
    'atlas-label-selected': me,
    'atlas-sites': mark(v.marks.sites, 11), 'atlas-dams': mark(v.marks.dams, 10), 'atlas-sections': mark(v.marks.sections, 9),
    'atlas-sites-icon': mark(v.marks.sites, 11), 'atlas-dams-icon': mark(v.marks.dams, 10), 'atlas-sections-icon': mark(v.marks.sections, 9),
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

/* The small pictures the map asks for by name: a town's dot, and the signs in the round markers. */
const SIGNS: Record<string, string> = {
  sites: 'M12 3V21M3 13Q3 21 12 21Q21 21 21 13M2 15L3 12L6 14M22 15L21 12L18 14M9 6H15M12 1a2 2 0 1 1-.1 0',
  dams: 'M3 5h18M5 6v11M12 6v11M19 6v11M2 19q3-2 5 0t5 0t5 0t5 0',
  sections: 'M3 7q2-3 5 0t5 0t5 0M3 13q2-3 5 0t5 0t5 0M3 19q2-3 5 0t5 0t5 0',
};
export function drawIcon(id: string): ImageData | null {
  const [what, name] = id.split('|'), g = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d');
  if (!g) return null;
  if (what === 'town' && name in LOOKS) {
    const c = LOOKS[name as BaseId];
    g.beginPath(); g.arc(16, 16, 5.5, 0, 7); g.fillStyle = c.town; g.fill(); g.lineWidth = 3; g.strokeStyle = c.halo; g.stroke();
  } else if (what === 'sign' && SIGNS[name]) {
    g.translate(2, 2); g.scale(1.166, 1.166); g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.stroke(new Path2D(SIGNS[name]));
  } else return null;
  return g.getImageData(0, 0, 32, 32);
}

export function compose(base: StyleSpecification, id: BaseId, v: View, index: Index | null = null): StyleSpecification {
  const c = LOOKS[id], look = id;
  const src = (name: string) => 'atlas-' + name;
  const zoomed = (...stops: unknown[]) => E(['interpolate', ['linear'], ['zoom'], ...stops]);
  const byCat = (colors: Record<string, string>) => E(['match', ['get', 'cat'], ...Object.keys(CATEGORIES).flatMap(k => [k, colors[k]]), colors.none]);
  const hovered = E(['boolean', ['feature-state', 'hover'], false]);
  /* The original drew at its own scale, k pixels to a unit; this is the same scale at each whole zoom. */
  const atScale = (from: number, to: number, f: (k: number) => unknown) => zoomed(...Array.from({ length: to - from + 1 }, (_, i) => from + i).flatMap(z => [z, f(2 ** (z - 8))]));
  /* a river's width grows with its length and as you zoom in */
  const wide = (extra: number, more: number | ExpressionSpecification = 0) =>
    atScale(5, 14, k => ['+', ['max', 0.8, ['min', 5, ['/', ['log2', ['+', 1, ['*', ['get', 'mi'], k]]], 3.7]]], extra, more]);
  const round = { 'line-join': 'round', 'line-cap': 'round' } as const;
  const line = (id: string, paint: object, more: object = {}): LayerSpecification =>
    ({ id, type: 'line', source: 'atlas', layout: round, paint, ...more } as LayerSpecification);
  const lakes = { 'source-layer': 'lakes' }, rivers = { 'source-layer': 'rivers' };
  const dot = (id: string, source: string, r: number | ExpressionSpecification, fill: string | ExpressionSpecification, stroke: string, w: number): LayerSpecification =>
    ({ id, type: 'circle', source: src(source), paint: { 'circle-radius': r, 'circle-color': fill, 'circle-stroke-color': stroke, 'circle-stroke-width': w } });
  /* a small dot far out, the full marker with its sign close in */
  const marker = (kind: keyof typeof MARK): LayerSpecification[] => [
    dot('atlas-' + kind, kind, E(['step', ['zoom'], 3.4, 9.2, 11]), MARK[kind], '#ffffff', 1.6),
    { id: `atlas-${kind}-icon`, type: 'symbol', source: src(kind), minzoom: 9.2, layout: { 'icon-image': 'sign|' + kind, 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
  ];

  const land: LayerSpecification[] = [
    { id: 'atlas-land', type: 'fill', source: src('maine'), filter: ['==', ['get', 'part'], 'in'],
      paint: { 'fill-color': c.wash, 'fill-antialias': false, 'fill-opacity': c.washA ? zoomed(10, c.washA, 11.8, Math.min(0.85, c.washA + 0.25)) : 0 } },
    { id: 'atlas-outside', type: 'fill', source: src('maine'), filter: ['==', ['get', 'part'], 'out'], paint: { 'fill-color': c.out, 'fill-antialias': false, 'fill-opacity': c.outA } },
  ];
  const edges: LayerSpecification[] = [
    { ...line('atlas-county', { 'line-color': c.county, 'line-width': zoomed(7, 0.8, 8, 1), 'line-opacity': zoomed(7, 0.4, 8, 0.6), 'line-dasharray': [4, 4] },
      { source: src('maine'), filter: ['==', ['get', 'part'], 'border'] }), layout: {} } as LayerSpecification,
    line('atlas-state-glow', { 'line-color': c.edge, 'line-width': 9, 'line-opacity': 0.16 }, { source: src('maine'), filter: ['==', ['get', 'part'], 'edge'] }),
    line('atlas-state', { 'line-color': c.edge, 'line-width': 1.6, 'line-opacity': 0.75 }, { source: src('maine'), filter: ['==', ['get', 'part'], 'edge'] }),
    line('atlas-county-selected-glow', { 'line-color': c.dark ? '#e9b95f' : '#ab6813', 'line-width': 7, 'line-opacity': 0.15 }, { source: src('counties') }),
    line('atlas-county-selected', { 'line-color': c.dark ? '#e9b95f' : '#ab6813', 'line-width': 2.4 }, { source: src('counties') }),
  ];
  const waters: LayerSpecification[] = [
    line('atlas-river-casing', { 'line-color': c.casing, 'line-width': wide(1.6) }, { ...rivers, minzoom: 7.5 }),
    line('atlas-river', { 'line-color': E(['case', hovered, c.dark ? '#ffffff' : '#143b50', c.river]), 'line-width': wide(0, E(['case', hovered, 1.4, 0])) }, rivers),
    line('atlas-halo-lake-glow', { 'line-color': GOLD, 'line-width': 12, 'line-opacity': 0.33 }, lakes),
    line('atlas-halo-lake', { 'line-color': PAPER, 'line-width': 6 }, lakes),
    line('atlas-halo-lake-ink', { 'line-color': NAVY, 'line-width': 3.4 }, lakes),
    { id: 'atlas-lake-fill', type: 'fill', source: 'atlas', ...lakes, paint: { 'fill-color': byCat(c.fill), 'fill-antialias': false, 'fill-opacity': E(['case', hovered, Math.min(1, c.fillA + 0.2), c.fillA]) } },
    line('atlas-lake-line', { 'line-color': E(['case', hovered, c.dark ? '#ffffff' : '#143b50', byCat(c.stroke)]),
      'line-width': zoomed(6, ['case', hovered, 2, 0.4], 10, ['case', hovered, 2.4, 0.8], 14, ['case', hovered, 3.2, 1.6]) }, lakes),
    line('atlas-halo-lake-gold', { 'line-color': GOLD, 'line-width': 1.3 }, lakes),
    line('atlas-halo-river-glow', { 'line-color': GOLD, 'line-width': 13, 'line-opacity': 0.33 }, rivers),
    line('atlas-halo-river', { 'line-color': PAPER, 'line-width': 7 }, rivers),
    line('atlas-halo-river-ink', { 'line-color': NAVY, 'line-width': 4.6 }, rivers),
    line('atlas-halo-river-gold', { 'line-color': '#f1bd55', 'line-width': 2.4 }, rivers),
    dot('atlas-halo-riverdot', 'riverPoints', 9, GOLD, NAVY, 2),
    dot('atlas-riverdot', 'riverPoints', E(['case', hovered, 6.5, 4]), c.river, c.halo, 1.5),
    dot('atlas-halo-dot', 'lakePoints', 9, GOLD, NAVY, 2),
    dot('atlas-dot', 'lakePoints', zoomed(6, ['case', hovered, 5.5, 2.4], 10, ['case', hovered, 6.5, 4]), byCat(c.fill), c.halo, 1),
    ...marker('sections'), ...marker('dams'), ...marker('sites'),
  ];

  /* a name sits on its lake once the lake is wide enough for it, and beside it before that */
  const acres = (n: number) => ['>=', ['get', 'acres'], n];
  const beside = ['literal', ['top', [0, 0.7], 'bottom', [0, -0.7], 'left', [0.8, 0], 'right', [-0.8, 0]]];
  const on = ['literal', ['center', [0, 0], 'top', [0, 0.7], 'bottom', [0, -0.7]]];
  const byRoom = (inside: unknown, outside: unknown) => E(['step', ['zoom'], outside,
    ...[[8, 40000], [9, 12000], [10, 4000], [11, 1200], [12, 350], [13, 90], [14, 20]]
      .flatMap(([z, n]) => [z, ['case', ['all', acres(n), ['==', ['get', 'shape'], 1]], inside, outside]])]);
  const text = (color: string) => ({ 'text-color': color, 'text-halo-color': c.halo, 'text-halo-width': 1.8 });
  const lakeName = (id: string, size: ExpressionSpecification | number, layout: object = {}): LayerSpecification => ({
    id, type: 'symbol', source: src('lakePoints'),
    layout: { ...font('Bold'), 'text-field': ['get', 'name'], 'text-variable-anchor-offset': byRoom(on, beside),
      'text-justify': 'auto', 'text-max-width': 7, 'text-line-height': 1.14, 'text-padding': 4, 'text-size': size, 'symbol-sort-key': ['-', 0, ['get', 'acres']], ...layout },
    paint: text(c.water),
  } as LayerSpecification);
  const lakeSize = atScale(6, 14, k => ['min', 17, ['max', 12, ['+', 11.5, ['*', 1.1, ['log2', ['+', 1, ['*', ['get', 'acres'], k ** 1.5 / 3500]]]]]]]);
  /* towns by size, smallest last; the picture beside the name is the town's dot */
  const town = (id: string, big: boolean): LayerSpecification => ({
    id, type: 'symbol', source: src('towns'),
    filter: ['all', [big ? '<=' : '>', ['get', 'rank'], 2], ['<=', ['get', 'rank'], ['step', ['zoom'], 1, 7.16, 2, 8.26, 3, 9.49, 4, 10.8, 5]]],
    layout: { ...font(big ? 'Bold' : 'Semibold'), 'text-field': ['get', 'name'], 'text-size': ['match', ['get', 'rank'], 1, 14, 2, 13, 12], 'icon-image': 'town|' + look, 'icon-size': big ? 1 : 0.8,
      'text-variable-anchor-offset': ['literal', ['left', [0.55, 0], 'right', [-0.55, 0], 'top', [0, 0.4], 'bottom', [0, -0.4]]], 'text-justify': 'auto', 'text-max-width': 20,
      'symbol-sort-key': ['get', 'rank'] },
    paint: text(c.town),
  } as LayerSpecification);
  const riverSize = 12;
  const names: LayerSpecification[] = [
    town('atlas-town-small', false),
    { id: 'atlas-county-label', type: 'symbol', source: src('countyPoints'), minzoom: 6.8, maxzoom: 10.2,
      layout: { ...font('Semibold'), 'text-field': ['get', 'name'], 'text-transform': 'uppercase', 'text-letter-spacing': 0.22, 'text-size': 11, 'text-padding': 6 },
      paint: { ...text(c.countyText), 'text-halo-width': 1.25 } },
    { id: 'atlas-river-label', type: 'symbol', source: 'atlas', ...rivers, minzoom: 7,
      layout: { ...font('Semibold'), 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-max-angle': 28, 'text-offset': [0, -0.9],
        'text-field': ['get', 'name'], 'text-size': riverSize, 'text-padding': 12, 'symbol-sort-key': ['-', 0, ['get', 'mi']] },
      paint: text(c.water) },
    { id: 'atlas-river-point-label', type: 'symbol', source: src('riverPoints'), minzoom: 10,
      layout: { ...font('Semibold'), 'text-field': ['get', 'name'], 'text-size': riverSize, 'text-variable-anchor-offset': beside,
        'text-justify': 'auto', 'text-max-width': 8 } as never,
      paint: text(c.water) },
    lakeName('atlas-label', lakeSize),
    town('atlas-town-big', true),
    lakeName('atlas-label-selected', 17, { 'text-allow-overlap': true }),
  ];

  const filters = viewFilters(v);
  for (const l of [...edges, ...waters, ...names]) if (filters[l.id] !== undefined) (l as { filter?: FilterSpecification }).filter = filters[l.id];
  const part = (name: string, geometry: Feature['geometry']): Feature => ({ type: 'Feature', properties: { part: name }, geometry });
  const world: Position[] = [[-100, 30], [-40, 30], [-40, 60], [-100, 60], [-100, 30]];
  const sources: Record<string, SourceSpecification> = {
    atlas: { type: 'vector', url: 'pmtiles://' + dataUrl('atlas.pmtiles'), promoteId: { lakes: 'id', rivers: 'id' } },
    [src('maine')]: { type: 'geojson', maxzoom: 12, data: { type: 'FeatureCollection', features: maine ? [
      part('in', { type: 'Polygon', coordinates: maine.rings }), part('out', { type: 'Polygon', coordinates: [world, ...maine.rings] }),
      part('edge', { type: 'MultiLineString', coordinates: maine.rings }), part('border', { type: 'MultiLineString', coordinates: maine.borders }),
    ] : [] } },
    [src('lakePoints')]: { type: 'geojson', data: lakePoints(index), promoteId: 'id', maxzoom: 13, buffer: 32 },
    [src('towns')]: { type: 'geojson', data: new URL(towns, document.baseURI).href, maxzoom: 12 },
    [src('counties')]: { type: 'geojson', data: counties ?? dataUrl('counties.geojson'), maxzoom: 12 },
  };
  for (const s of POINT_SOURCES)
    sources[src(s)] = { type: 'geojson', data: dataUrl(s + '.geojson'), maxzoom: 13, buffer: 32, ...(s === 'riverPoints' ? { promoteId: 'id' } : {}) };

  /* bottom to top: pictures, sea, wash, borders, roads, waters, names */
  const is = (...types: string[]) => (l: LayerSpecification) => types.includes(l.type) || (l.id === 'water' && types.includes('sea'));
  const pictures = base.layers.filter(is('background', 'raster', 'sea')), over = base.layers.filter(is('symbol'));
  const roads = base.layers.filter(l => !pictures.includes(l) && !over.includes(l));
  return { ...base, sources: { ...base.sources, ...sources }, layers: [...pictures, ...land, ...edges, ...roads, ...waters, ...over, ...names] };
}
