/* Builds the whole MapLibre style: a basemap underneath, our layers on top. */
import type { ExpressionSpecification, FilterSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import type { BaseId } from './app.svelte';
import { CATEGORIES, dataUrl } from './data';

const css = { navy: '#15394D', river: '#2B7296', minor: '#6F9DB2', halo: '#E0B63F', forest: '#24553F', brick: '#9A3324', paper: '#F7F6F0' };
const DATA_BY = 'Data: Maine DEP / MDIFW / DMR / MaineGeoLibrary';
const OFM = 'https://tiles.openfreemap.org/';
const usgs = (service: string): StyleSpecification => ({
  version: 8, glyphs: OFM + 'fonts/{fontstack}/{range}.pbf',
  sources: { usgs: { type: 'raster', tiles: [`https://basemap.nationalmap.gov/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 16, attribution: 'USGS The National Map' } },
  layers: [{ id: 'usgs', type: 'raster', source: 'usgs' }],
});
const blank = (): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#E9ECE1' } }] });

export const BASES: Record<BaseId, string> = { field: 'Field', topo: 'Topo', street: 'Street', satellite: 'Satellite', dark: 'Dark' };
const REMOTE: Partial<Record<BaseId, string>> = { field: 'positron', street: 'liberty', dark: 'dark' };
/* the field basemap is Positron in Trail Tiles colors */
const FIELD: Record<string, [string, string]> = {
  background: ['background-color', '#F0EFE4'], park: ['fill-color', '#DCE6D3'], water: ['fill-color', '#C4DAE2'],
  landcover_wood: ['fill-color', '#D3DFCB'], landuse_residential: ['fill-color', '#E8E5D8'], waterway: ['line-color', '#B4CFDA'],
};

const fetched = new Map<BaseId, StyleSpecification>();
/* Returns the basemap, or a plain background when it cannot load. */
export async function loadBase(id: BaseId): Promise<{ style: StyleSpecification; ok: boolean }> {
  if (id === 'topo') return { style: usgs('USGSTopo'), ok: true };
  if (id === 'satellite') return { style: usgs('USGSImageryOnly'), ok: true };
  const have = fetched.get(id);
  if (have) return { style: have, ok: true };
  try {
    const r = await fetch(`${OFM}styles/${REMOTE[id]}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const style: StyleSpecification = await r.json();
    /* our own layers name the waters */
    style.layers = style.layers.filter(l => !(l.type === 'symbol' && /^water/.test(l['source-layer'] ?? '')));
    if (id === 'field') for (const l of style.layers) {
      const c = FIELD[l.id];
      if (c) (l as { paint?: Record<string, unknown> }).paint = { ...l.paint, [c[0]]: c[1] };
    }
    fetched.set(id, style);
    return { style, ok: true };
  } catch (e) { console.warn('basemap not loaded', e); return { style: blank(), ok: false }; }
}

export interface View {
  lakes: string[] | null; rivers: string[] | null; /* null means every one */
  few: boolean; county: string; selected: string;
  marks: { labels: boolean; sites: boolean; sections: boolean; dams: boolean };
}
type Expr = ExpressionSpecification | boolean;
const E = (x: unknown) => x as ExpressionSpecification;
const among = (key: string, ids: string[] | null): Expr => ids === null ? true : ids.length ? E(['match', ['get', key], ids, true, false]) : false;

/* The filter of each of our layers for what is on show now. */
export function viewFilters(v: View): Record<string, FilterSpecification> {
  const me = E(['==', ['get', 'id'], v.selected]), mine = E(['==', ['get', 'owner'], v.selected]);
  const lake = among('id', v.lakes), river = among('id', v.rivers);
  /* bigger lakes first, smaller ones as you zoom in; a county or a short list of matches shows more */
  const k = v.few ? 0 : v.county ? 0.3 : 1;
  const sized = (a: number[]) => E(['>=', ['get', 'acres'], ['step', ['zoom'], a[0] * k, 7, a[1] * k, 8, a[2] * k, 9, a[3] * k, 10, a[4] * k, 11, a[5] * k, 12, a[6] * k]]);
  const riverZoom: Expr = v.few ? true : E(['>=', ['zoom'], ['case', ['==', ['get', 'tier'], 0], 11, ['>=', ['get', 'mi'], 40], 7, 8]]);
  const owners = v.lakes === null && v.rivers === null ? true
    : E(['any', v.lakes === null ? ['!=', ['slice', ['get', 'owner'], 0, 2], 'MS'] : among('owner', v.lakes), among('owner', v.rivers)]);
  const mark = (on: boolean, zoom: number) => E(['any', mine, ['all', on, ['>=', ['zoom'], zoom], owners]]);
  return {
    'atlas-halo-lake': me, 'atlas-halo-river': me, 'atlas-halo-dot': me, 'atlas-halo-riverdot': me,
    'atlas-lake-fill': E(['any', me, lake]), 'atlas-lake-line': E(['any', me, lake]),
    'atlas-river': E(['any', me, ['all', river, riverZoom]]),
    'atlas-riverdot': E(['any', me, ['all', river, v.few || E(['>=', ['zoom'], 9])]]),
    'atlas-river-label': E(['any', me, ['all', v.marks.labels, river]]),
    'atlas-dot': E(['any', me, ['all', lake, sized([8000, 3000, 1200, 450, 150, 0, 0])]]),
    'atlas-label': E(['all', v.marks.labels, ['!', me], lake, sized([8000, 8000, 3000, 1200, 450, 150, 0])]),
    'atlas-label-selected': me,
    'atlas-sites': mark(v.marks.sites, 11), 'atlas-dams': mark(v.marks.dams, 10), 'atlas-sections': mark(v.marks.sections, 9),
    'atlas-county-selected': E(['==', ['get', 'name'], v.county]),
  } as Record<string, FilterSpecification>;
}

/* lake and river outlines come from atlas.pmtiles; these small layers load whole */
const SOURCES = ['lakePoints', 'riverPoints', 'sites', 'dams', 'sections', 'counties', 'countyPoints'];
export const CLICKABLE = ['atlas-sites', 'atlas-dams', 'atlas-sections', 'atlas-dot', 'atlas-label', 'atlas-label-selected', 'atlas-riverdot', 'atlas-river', 'atlas-river-label', 'atlas-lake-fill'];

export function compose(base: StyleSpecification, id: BaseId, v: View): StyleSpecification {
  const light = id === 'dark' || id === 'satellite';
  const text = { 'text-color': light ? '#fff' : css.navy, 'text-halo-color': light ? '#0E1A21' : css.paper, 'text-halo-width': 1.6 };
  const line = light ? '#C9DEE6' : css.forest;
  const color = E(['match', ['get', 'cat'], ...Object.entries(CATEGORIES).flatMap(([k, c]) => [k, c.color]), '#74838A']);
  const width = (extra = 0) => E(['interpolate', ['linear'], ['zoom'], 7, ['+', ['*', ['get', 'width'], 0.5], extra], 12, ['+', ['get', 'width'], extra], 16, ['+', ['*', ['get', 'width'], 1.6], extra]]);
  const src = (name: string) => 'atlas-' + name;
  const dot = (id: string, source: string, r: number, fill: string, stroke: string, w: number, minzoom = 0): LayerSpecification =>
    ({ id, type: 'circle', source: src(source), minzoom, paint: { 'circle-radius': r, 'circle-color': fill, 'circle-stroke-color': stroke, 'circle-stroke-width': w } });
  const font = (f: string) => base.glyphs ? { 'text-font': [f] } : {};
  const layers: LayerSpecification[] = [
    { id: 'atlas-county', type: 'line', source: src('counties'), paint: { 'line-color': line, 'line-opacity': 0.45, 'line-dasharray': [5, 5] } },
    { id: 'atlas-county-selected', type: 'line', source: src('counties'), paint: { 'line-color': line, 'line-width': 2.5 } },
    { id: 'atlas-halo-lake', type: 'line', source: 'atlas', 'source-layer': 'lakes', layout: { 'line-join': 'round' }, paint: { 'line-color': css.halo, 'line-width': 9, 'line-opacity': 0.75 } },
    { id: 'atlas-halo-river', type: 'line', source: 'atlas', 'source-layer': 'rivers', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': css.halo, 'line-width': width(9), 'line-opacity': 0.75 } },
    { id: 'atlas-river', type: 'line', source: 'atlas', 'source-layer': 'rivers', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': E(['match', ['get', 'tier'], 1, light ? '#6DB1CF' : css.river, css.minor]), 'line-width': width() } },
    { id: 'atlas-lake-fill', type: 'fill', source: 'atlas', 'source-layer': 'lakes', minzoom: 7, paint: { 'fill-color': color, 'fill-opacity': 0.45 } },
    { id: 'atlas-lake-line', type: 'line', source: 'atlas', 'source-layer': 'lakes', minzoom: 7, paint: { 'line-color': color, 'line-width': 1.2 } },
    dot('atlas-halo-riverdot', 'riverPoints', 12, css.halo, css.navy, 1), dot('atlas-riverdot', 'riverPoints', 5, css.river, '#fff', 2),
    dot('atlas-halo-dot', 'lakePoints', 12, css.halo, css.navy, 1),
    { id: 'atlas-dot', type: 'circle', source: src('lakePoints'), paint: { 'circle-radius': 5, 'circle-color': color, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } },
    dot('atlas-sections', 'sections', 5, '#fff', css.forest, 3), dot('atlas-dams', 'dams', 5, css.brick, '#fff', 2), dot('atlas-sites', 'sites', 5.5, css.navy, '#fff', 2),
  ];
  if (base.glyphs) {
    const label = (id: string): LayerSpecification => ({
      id, type: 'symbol', source: src('lakePoints'),
      layout: { ...font('Noto Sans Regular'), 'text-field': ['get', 'name'], 'text-size': 12.5, 'text-anchor': 'left', 'text-offset': [0.8, 0], 'text-justify': 'left', 'text-max-width': 12,
        'symbol-sort-key': ['-', 0, ['get', 'acres']], 'text-allow-overlap': id === 'atlas-label-selected' },
      paint: text,
    });
    layers.push(
      { id: 'atlas-county-label', type: 'symbol', source: src('countyPoints'), maxzoom: 9, layout: { ...font('Noto Sans Italic'), 'text-field': ['get', 'name'], 'text-size': 14 }, paint: { ...text, 'text-color': line } },
      { id: 'atlas-river-label', type: 'symbol', source: 'atlas', 'source-layer': 'rivers', minzoom: 10, layout: { ...font('Noto Sans Italic'), 'symbol-placement': 'line', 'text-max-angle': 75, 'symbol-spacing': 350, 'text-field': ['get', 'name'], 'text-size': 12, 'symbol-sort-key': ['-', 0, ['get', 'mi']] }, paint: { ...text, 'text-color': light ? '#BFE0EE' : '#1F566F' } },
      label('atlas-label'), label('atlas-label-selected'),
    );
  }
  const filters = viewFilters(v);
  for (const l of layers) if (filters[l.id] !== undefined) (l as { filter?: FilterSpecification }).filter = filters[l.id];
  const sources: Record<string, SourceSpecification> = { atlas: { type: 'vector', url: 'pmtiles://' + dataUrl('atlas.pmtiles'), attribution: DATA_BY } };
  for (const s of SOURCES) sources[src(s)] = { type: 'geojson', data: dataUrl(s + '.geojson') };
  return { ...base, sources: { ...base.sources, ...sources }, layers: [...base.layers, ...layers] };
}
