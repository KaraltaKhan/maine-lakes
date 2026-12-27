/* Turns the v1 data files (../*.js) into what the app loads:
   index.json      small record per water, for search, filters and lists
   detail/*.json   everything else, in shards that load when a water is opened
   atlas.pmtiles   lake and river outlines as vector tiles (needs tippecanoe: brew install tippecanoe)
   *.geojson       the small map layers
   No values are invented or corrected here, except that streams named "<Null>" become "Unnamed stream". */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = fileURLToPath(new URL('../public/data/', import.meta.url));
const SHARDS = 50; /* keep in step with src/lib/data.ts */

const ctx = vm.createContext({});
for (const f of ['lakes_data', 'lakes_counties', 'lakes_regs', 'lakes_shapes', 'reg_codes', 'streams_data', 'streams_shapes'])
  vm.runInContext(readFileSync(root + f + '.js', 'utf8'), ctx, { filename: f + '.js' });
const v1 = vm.runInContext('({LAKES,SPN,STAT,COUNTIES,LAKE_REGS,SHAPES,REG_CODES,STREAMS,STREAM_SHAPES})', ctx);

const species = [], speciesAt = new Map();
const sp = name => {
  if (!speciesAt.has(name)) { speciesAt.set(name, species.length); species.push(name); }
  return speciesAt.get(name);
};
const uniq = a => [...new Set(a)];
const lngLat = ([lat, lng]) => [lng, lat];
const year = d => (d ? +d.slice(0, 4) : undefined);
const some = a => (a && a.length ? a : undefined);
const feature = (geometry, properties) => ({ type: 'Feature', geometry, properties });
/* The first zoom whose tiles hold an outline: about when it is big enough on screen to see. */
const from = (minzoom, f) => ({ ...f, tippecanoe: { minzoom } });
const lakeZoom = acres => acres >= 8000 ? 5 : acres >= 1000 ? 7 : acres >= 150 ? 8 : acres >= 40 ? 9 : acres >= 10 ? 10 : 11;
const riverZoom = (tier, mi) => tier ? (mi >= 40 ? 5 : 7) : mi >= 20 ? 8 : mi >= 8 ? 9 : mi >= 3 ? 10 : 11;
const point = (ll, properties) => feature({ type: 'Point', coordinates: lngLat(ll) }, properties);
function bounds(points) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [lat, lng] of points) { w = Math.min(w, lng); e = Math.max(e, lng); s = Math.min(s, lat); n = Math.max(n, lat); }
  return [w, s, e, n];
}
function category(principal) {
  const p = principal.join(' ').toLowerCase();
  const cold = /trout|salmon|charr|splake|whitefish|cusk|togue/.test(p);
  const warm = /bass|pickerel|perch|pike|crappie|sunfish|bullhead|muskellunge|walleye|pumpkinseed|bluegill/.test(p);
  return cold && warm ? 'mixed' : cold ? 'cold' : warm ? 'warm' : 'none';
}

const layers = { lakes: [], lakePoints: [], rivers: [], riverPoints: [], sites: [], dams: [], sections: [], counties: [], countyPoints: [] };
const lakeShards = Array.from({ length: SHARDS }, () => ({})), riverShards = Array.from({ length: SHARDS }, () => ({}));

const lakes = v1.LAKES.map(l => {
  const list = l.species.map(([i, s]) => [v1.SPN[i], v1.STAT[s]]);
  const present = list.filter(([, s]) => !s.startsWith('Extirpated'));
  const principal = uniq([...l.principal, ...present.filter(([, s]) => s === 'Principal Fishery').map(([n]) => n)]);
  const id = String(l.midas), cat = category(l.principal), shape = v1.SHAPES[id];
  const props = { id, name: l.name.replace(/ \(.*\)/, ''), cat, acres: l.acres ?? 0 };
  if (shape) layers.lakes.push(from(lakeZoom(props.acres), feature({ type: 'MultiPolygon', coordinates: shape.map(p => p.map(r => r.map(lngLat))) }, props)));
  layers.lakePoints.push(point(l.ll, props));
  l.sites.forEach(s => layers.sites.push(point(s.ll, { owner: id, water: l.name, title: s.kind, text: [s.town, s.info].filter(Boolean).join('. ') })));
  const { midas, name, ll, species: _s, rank, cty, ...rest } = l;
  lakeShards[l.midas % SHARDS][id] = { ...rest, species: list, regs: v1.LAKE_REGS[id] ?? '' };
  return {
    id, name: l.name, cty: l.cty, ll: lngLat(l.ll), size: l.acres ?? undefined, cat, depth: l.max ?? undefined,
    sp: uniq(present.map(([n]) => sp(n))), pr: principal.map(sp), stocked: year(l.lastStocked),
    launch: l.access === 'Yes' || l.sites.length ? 1 : undefined, inv: l.invStatus ?? undefined,
    clear: /^crystal/i.test(l.wq) ? 1 : undefined, heritage: l.heritage ? 1 : undefined, aka: some(l.aka),
    box: shape ? bounds(shape.flat(2)) : undefined,
  };
}).sort((a, b) => (b.size ?? 0) - (a.size ?? 0) || a.name.localeCompare(b.name));

const rivers = v1.STREAMS.map(s => {
  const name = s.name === '<Null>' ? 'Unnamed stream' : s.name;
  const list = s.species ?? [], line = v1.STREAM_SHAPES[s.id], mi = s.mi || 0, o = s.order || 0;
  const width = mi >= 80 || o >= 6 ? 5 : mi >= 30 || o >= 5 ? 4 : mi >= 10 || o >= 4 ? 3 : mi >= 3 || o >= 3 ? 2.2 : 1.4;
  const props = { id: s.id, name, tier: s.tier ? 1 : 0, mi, width };
  if (line) layers.rivers.push(from(riverZoom(s.tier, mi), feature({ type: 'MultiLineString', coordinates: line.map(p => p.map(lngLat)) }, props)));
  else layers.riverPoints.push(point(s.ll, props));
  (s.sites ?? []).forEach(x => layers.sites.push(point(x.ll, { owner: s.id, water: name, title: x.kind, text: [x.town, x.info].filter(Boolean).join('. ') })));
  (s.dams ?? []).forEach(x => layers.dams.push(point(x.ll, { owner: s.id, water: name, title: x.name,
    text: [x.town, x.fishway && 'Fishway: ' + x.fishway, x.breach && 'Breach: ' + x.breach, 'The dam survey can include dams that have since been removed.'].filter(Boolean).join('. ') })));
  (s.sections ?? []).forEach(x => layers.sections.push(point(x.ll, { owner: s.id, water: x.river, title: x.name,
    text: [`Fishing guide book p. ${x.page}`, x.species, x.season && 'Best: ' + x.season, x.changed].filter(Boolean).join('. ') })));
  const { id, name: _n, cty, ll, mi: _m, tier, ...rest } = s;
  riverShards[+s.id.slice(2) % SHARDS][id] = rest;
  return {
    id, name, cty: s.cty ?? [], ll: lngLat(s.ll), size: s.mi, tier: s.tier ? 1 : undefined,
    sp: uniq(list.filter(x => x[1] !== 'Historic / protected').map(x => sp(x[0]))), stocked: year(s.lastStocked),
    launch: s.sites?.length ? 1 : undefined, dam: s.dams?.length ? 1 : undefined,
    book: s.notes || s.season || s.book ? 1 : undefined, regs: s.regCodes?.length || s.regs ? 1 : undefined,
    approx: s.approx ? 1 : undefined, box: line ? bounds(line.flat()) : undefined,
  };
}).sort((a, b) => (b.size ?? 0) - (a.size ?? 0) || a.name.localeCompare(b.name));

const countyBox = {};
for (const [name, rings] of Object.entries(v1.COUNTIES)) {
  /* v1 stores either one polygon's rings or several polygons, so look at the nesting */
  const outlines = typeof rings[0][0][0] === 'number' ? rings : rings.flat();
  const b = countyBox[name] = bounds(outlines.flat());
  outlines.forEach(r => layers.counties.push(feature({ type: 'LineString', coordinates: [...r, r[0]].map(lngLat) }, { name })));
  layers.countyPoints.push(feature({ type: 'Point', coordinates: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] }, { name }));
}

/* Stop the build rather than publish something broken. */
const problems = [];
for (const [kind, list] of [['lake', lakes], ['river', rivers]]) {
  if (new Set(list.map(w => w.id)).size !== list.length) problems.push(`duplicate ${kind} ids`);
  for (const w of list) if (!(w.ll[0] > -71.2 && w.ll[0] < -66.8 && w.ll[1] > 42.9 && w.ll[1] < 47.5)) problems.push(`${kind} ${w.id} is outside Maine`);
}
for (const w of [...v1.LAKES, ...v1.STREAMS]) for (const c of w.regCodes ?? []) if (!v1.REG_CODES[c]) problems.push(`${w.name}: unknown rule code ${c}`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

rmSync(out, { recursive: true, force: true });
mkdirSync(out + 'detail', { recursive: true });
const write = (file, data) => writeFileSync(out + file, JSON.stringify(data));
write('index.json', { species, codes: v1.REG_CODES, countyBox, lakes, rivers });
lakeShards.forEach((d, i) => write(`detail/lake-${i}.json`, d));
riverShards.forEach((d, i) => write(`detail/river-${i}.json`, d));
const TILED = ['lakes', 'rivers'], temp = mkdtempSync(join(tmpdir(), 'maine-lakes-'));
for (const [name, features] of Object.entries(layers))
  writeFileSync(join(TILED.includes(name) ? temp : out, name + '.geojson'), JSON.stringify({ type: 'FeatureCollection', features }));
/* -r1 and the two no-limit flags keep every water: by default tippecanoe thins out crowded tiles */
const run = spawnSync('tippecanoe', ['-q', '-f', '-o', out + 'atlas.pmtiles', '-Z5', '-z12', '-r1', '--no-feature-limit', '--no-tile-size-limit', '--buffer=8',
  ...TILED.flatMap(n => ['-L', `${n}:${join(temp, n + '.geojson')}`])], { stdio: 'inherit' });
rmSync(temp, { recursive: true, force: true });
if (run.error || run.status) {
  console.error(run.error?.code === 'ENOENT' ? 'tippecanoe is not installed. On a Mac: brew install tippecanoe' : 'tippecanoe could not build the outlines');
  process.exit(1);
}
console.log(`${lakes.length} lakes, ${rivers.length} rivers, ` + Object.entries(layers).map(([k, v]) => `${v.length} ${k}`).join(', '));
