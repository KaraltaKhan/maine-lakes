/* Turns the files in source-data/ into what the app loads:
   index.json      small record per water, for search, filters and lists
   detail/*.json   everything else, in shards that load when a water is opened
   atlas.pmtiles   lake and river outlines as vector tiles (needs tippecanoe: brew install tippecanoe)
   *.geojson       the small map layers
   glyphs.json     a tiny outline of every water, for the lists
   No values are invented or corrected here, except that streams named "<Null>" become "Unnamed stream"
   and counties written "Name-Canada" become "Name (Canada)", like the rest. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, statSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('../../source-data/', import.meta.url));
const dest = fileURLToPath(new URL('../public/data/', import.meta.url));
const out = fileURLToPath(new URL('../public/data.new/', import.meta.url)); /* swapped in only when complete */
const SHARDS = 53; /* keep in step with src/lib/data.ts; prime, because most MIDAS numbers are even */
/* River notes, season, book, atlas and sections are prose from the DeLorme printed fishing guide, whose reuse
   rights are unconfirmed. Turn this on only with permission to republish them. */
const INCLUDE_BOOK = false;
const SOURCES = ['lakes_data', 'lakes_counties', 'lakes_regs', 'lakes_shapes', 'reg_codes', 'streams_data', 'streams_shapes'];

/* nothing to do when the output is newer than everything it is made from (--force to rebuild anyway) */
const done = dest + '.done';
if (!process.argv.includes('--force') && existsSync(done)
  && [...SOURCES.map(f => root + f + '.js'), fileURLToPath(import.meta.url)].every(f => statSync(f).mtimeMs < statSync(done).mtimeMs)) {
  console.log('Data is up to date.');
  process.exit(0);
}

const ctx = vm.createContext({});
for (const f of SOURCES)
  vm.runInContext(readFileSync(root + f + '.js', 'utf8'), ctx, { filename: f + '.js' });
const source = vm.runInContext('({LAKES,SPN,STAT,COUNTIES,LAKE_REGS,SHAPES,REG_CODES,STREAMS,STREAM_SHAPES})', ctx);

const species = [], speciesAt = new Map();
const sp = name => {
  if (!speciesAt.has(name)) { speciesAt.set(name, species.length); species.push(name); }
  return speciesAt.get(name);
};
const uniq = a => [...new Set(a)];
const counties = a => uniq(a.map(c => c.replace(/-Canada$/, ' (Canada)')));
const lngLat = ([lat, lng]) => [lng, lat];
const year = d => (d ? +d.slice(0, 4) : undefined);
const some = a => (a && a.length ? a : undefined);
const feature = (geometry, properties) => ({ type: 'Feature', geometry, properties });
/* The first zoom whose tiles hold an outline: about when it is big enough on screen to see. */
const from = (minzoom, f) => ({ ...f, tippecanoe: { minzoom } });
const lakeZoom = acres => acres >= 700 ? 5 : acres >= 100 ? 7 : acres >= 30 ? 8 : acres >= 10 ? 9 : 10;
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

/* Outlines as SVG paths, for the lists and the top of the details sheet. Same shapes, simplified to what can be seen. */
function thin(pts, eps) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts.at(-1), len = Math.hypot(bx - ax, by - ay);
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], d = len ? Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / len : Math.hypot(x - ax, y - ay);
    if (d > far) { far = d; at = i; }
  }
  return far <= eps ? [pts[0], pts.at(-1)] : [...thin(pts.slice(0, at + 1), eps).slice(0, -1), ...thin(pts.slice(at), eps)];
}
/* A ring ends where it starts, so thin it as two halves, split at the point farthest from the start. */
function ring(pts, eps) {
  let at = 0, far = -1;
  pts.forEach(([x, y], i) => { const d = Math.hypot(x - pts[0][0], y - pts[0][1]); if (d > far) { far = d; at = i; } });
  return [...thin(pts.slice(0, at + 1), eps).slice(0, -1), ...thin(pts.slice(at), eps)];
}
/* The state stores a river as many short pieces: join those that share an end. */
function joined(lines) {
  const key = p => p[0] + ',' + p[1], ends = new Map(), used = new Set(), out = [];
  lines.forEach((l, i) => { for (const p of [l[0], l.at(-1)]) (ends.get(key(p)) ?? ends.set(key(p), []).get(key(p))).push(i); });
  /* the unused pieces that carry on from point p, each turned to start there */
  const onward = p => {
    const tail = [];
    for (;;) {
      const i = ends.get(key(p))?.find(j => !used.has(j));
      if (i === undefined) return tail;
      used.add(i);
      const l = key(lines[i][0]) === key(p) ? lines[i] : lines[i].toReversed();
      for (let k = 1; k < l.length; k++) tail.push(l[k]);
      p = l.at(-1);
    }
  };
  for (let i = lines.length - 1; i >= 0; i--) {
    if (used.has(i)) continue;
    used.add(i);
    const after = onward(lines[i].at(-1)), before = onward(lines[i][0]);
    out.push([...before.reverse(), ...lines[i], ...after]);
  }
  return out;
}
/* Point-in-polygon and interior visual center (24x24 pole-of-inaccessibility grid),
   so L-shaped counties like Aroostook keep their label strictly inside. */
function pip([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function labelPoint(outlines) {
  let bestRing = outlines[0], maxA = -1;
  for (const r of outlines) {
    const [w, s, e, n] = bounds(r);
    if ((e - w) * (n - s) > maxA) { maxA = (e - w) * (n - s); bestRing = r; }
  }
  const ring = bestRing.map(lngLat);
  const [w, s, e, n] = bounds(bestRing), sq = Math.cos((s + n) / 2 * Math.PI / 180);
  let best = [(w + e) / 2, (s + n) / 2], bestD = -Infinity;
  for (let gx = 0; gx <= 24; gx++) for (let gy = 0; gy <= 24; gy++) {
    const x = w + (e - w) * gx / 24, y = s + (n - s) * gy / 24;
    if (!pip([x, y], ring)) continue;
    let d = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      d = Math.min(d, distToSeg(x * sq, y, a[0] * sq, a[1], b[0] * sq, b[1]));
    }
    if (d > bestD) { bestD = d; best = [x, y]; }
  }
  return best;
}

function outline(lines, size, eps, least, closed) {
  const [w, s, e, n] = bounds(lines.flat()), squeeze = Math.cos((s + n) / 2 * Math.PI / 180);
  const span = Math.max((e - w) * squeeze, n - s) || 1e-6, k = size / span;
  const reach = l => { const b = bounds(l); return Math.max((b[2] - b[0]) * squeeze, b[3] - b[1]) * k; };
  const big = Math.max(...lines.map(reach));
  const d = lines.filter(l => reach(l) >= Math.min(least, big)).map(l => {
    const raw = l.map(([lat, lng]) => [(lng - w) * squeeze * k, (n - lat) * k]);
    let pts = (closed ? ring(raw, eps) : thin(raw, eps)).map(p => p.map(Math.round));
    /* a sliver must not collapse into a line: keep its shape, to a tenth */
    if (closed && new Set(pts.map(String)).size < 3) pts = ring(raw, 0).map(p => p.map(v => +v.toFixed(1)));
    /* Z already closes the path, so drop the duplicate trailing vertex */
    if (closed && pts.length > 2 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
    return 'M' + pts.map(p => p.join(' ')).join('L') + (closed ? 'Z' : '');
  }).join('');
  return { d, w: Math.round((e - w) * squeeze * k), h: Math.round((n - s) * k), mi: +(span * 69.1).toFixed(5) };
}
const glyphs = {}, quietGlyphs = {}; /* rivers with no fishing information are loaded only when listed */
const glyph = (id, lines, closed, into = glyphs) => { const g = outline(lines, 60, closed ? 1 : 1.6, closed ? 6 : 1.5, closed); into[id] = [g.w, g.h, g.d]; };

const layers = { lakes: [], rivers: [], riverPoints: [], sites: [], dams: [], sections: [], counties: [], countyPoints: [] };
const lakeShards = Array.from({ length: SHARDS }, () => ({})), riverShards = Array.from({ length: SHARDS }, () => ({}));

const lakes = source.LAKES.map(l => {
  const list = l.species.map(([i, s]) => [source.SPN[i], source.STAT[s]]);
  const present = list.filter(([, s]) => !s.startsWith('Extirpated'));
  const principal = uniq([...l.principal, ...present.filter(([, s]) => s === 'Principal Fishery').map(([n]) => n)]);
  const id = String(l.midas), cat = category(l.principal), shape = source.SHAPES[id];
  if (shape) glyph(id, shape.flat(), true);
  if (shape) layers.lakes.push(from(lakeZoom(l.acres ?? 0), feature({ type: 'MultiPolygon', coordinates: shape.map(p => p.map(r => r.map(lngLat))) }, { id, cat })));
  l.sites.forEach(s => layers.sites.push(point(s.ll, { owner: id, water: l.name, title: s.kind, text: [s.town, s.info].filter(Boolean).join('. ') })));
  const { midas, name, ll, species: _s, rank, cty, soundings, accessTypes, ...rest } = l;
  lakeShards[l.midas % SHARDS][id] = { ...rest, species: list, regs: source.LAKE_REGS[id] ?? '', outline: shape && outline(shape.flat(), 1000, 1.2, 3, true) };
  return {
    id, name: l.name, cty: counties(l.cty), ll: lngLat(l.ll), size: l.acres ?? undefined, cat, depth: l.max ?? undefined,
    sp: uniq(present.map(([n]) => sp(n))), pr: principal.map(sp), stocked: year(l.lastStocked),
    launch: l.access === 'Yes' || l.sites.length ? 1 : undefined, inv: l.invStatus ?? undefined,
    clear: /^crystal/i.test(l.wq) ? 1 : undefined, heritage: l.heritage ? 1 : undefined, aka: some(l.aka),
    box: shape ? bounds(shape.flat(2)) : undefined,
  };
}).sort((a, b) => (b.size ?? 0) - (a.size ?? 0) || a.name.localeCompare(b.name));

const rivers = source.STREAMS.map(s => {
  const name = s.name === '<Null>' ? 'Unnamed stream' : s.name;
  const list = s.species ?? [], line = source.STREAM_SHAPES[s.id], runs = line ? joined(line) : null, mi = s.mi || 0, o = s.order || 0;
  const width = mi >= 80 || o >= 6 ? 5 : mi >= 30 || o >= 5 ? 4 : mi >= 10 || o >= 4 ? 3 : mi >= 3 || o >= 3 ? 2.2 : 1.4;
  const props = { id: s.id, name, tier: s.tier ? 1 : 0, mi, width };
  if (runs) glyph(s.id, runs, false, s.tier ? glyphs : quietGlyphs);
  if (runs) layers.rivers.push(from(riverZoom(s.tier, mi), feature({ type: 'MultiLineString', coordinates: runs.map(p => p.map(lngLat)) }, props)));
  else layers.riverPoints.push(point(s.ll, props));
  (s.sites ?? []).forEach(x => layers.sites.push(point(x.ll,
    { owner: s.id, tier: props.tier, water: name, title: x.kind, text: [x.town, x.info].filter(Boolean).join('. ') })));
  (s.dams ?? []).forEach(x => layers.dams.push(point(x.ll, { owner: s.id, tier: props.tier, water: name, title: x.name,
    text: [x.town, x.fishway && 'Fishway: ' + x.fishway, x.breach && 'Breach: ' + x.breach].filter(Boolean).join('. ') })));
  (INCLUDE_BOOK ? s.sections ?? [] : []).forEach(x => layers.sections.push(point(x.ll, { owner: s.id, tier: props.tier, water: x.river, title: x.name,
    text: [`Fishing guide book p. ${x.page}`, x.species, x.season && 'Best: ' + x.season, x.changed].filter(Boolean).join('. ') })));
  const { id, name: _n, cty, ll, mi: _m, tier, approx, protected: _p, conf, ...rest } = s;
  if (!INCLUDE_BOOK) for (const k of ['notes', 'season', 'book', 'atlas', 'sections']) delete rest[k];
  riverShards[+s.id.slice(2) % SHARDS][id] = { ...rest, outline: runs && outline(runs, 1000, 1.5, 4, false) };
  return {
    id, name, cty: counties(s.cty ?? []), ll: lngLat(s.ll), size: s.mi, tier: s.tier ? 1 : undefined,
    sp: uniq(list.filter(x => x[1] !== 'Historic / protected').map(x => sp(x[0]))), stocked: year(s.lastStocked),
    launch: s.sites?.length ? 1 : undefined, dam: s.dams?.length ? 1 : undefined,
    book: INCLUDE_BOOK && (s.notes || s.season || s.book) ? 1 : undefined, regs: s.regCodes?.length || s.regs ? 1 : undefined,
    approx: s.approx ? 1 : undefined, box: line ? bounds(line.flat()) : undefined,
  };
}).sort((a, b) => (b.size ?? 0) - (a.size ?? 0) || a.name.localeCompare(b.name));

const countyBox = {};
for (const [name, rings] of Object.entries(source.COUNTIES)) {
  /* the source stores either one polygon's rings or several polygons, so look at the nesting */
  const outlines = typeof rings[0][0][0] === 'number' ? rings : rings.flat();
  const b = countyBox[name] = bounds(outlines.flat());
  outlines.forEach(r => layers.counties.push(feature({ type: 'LineString', coordinates: [...r, r[0]].map(lngLat) }, { name })));
  layers.countyPoints.push(feature({ type: 'Point', coordinates: labelPoint(outlines) }, { name }));
}

/* Stop the build rather than publish something broken. */
const problems = [];
for (const [kind, list] of [['lake', lakes], ['river', rivers]]) {
  if (new Set(list.map(w => w.id)).size !== list.length) problems.push(`duplicate ${kind} ids`);
  for (const w of list) if (!(w.ll[0] > -71.2 && w.ll[0] < -66.8 && w.ll[1] > 42.9 && w.ll[1] < 47.5)) problems.push(`${kind} ${w.id} is outside Maine`);
}
for (const w of [...source.LAKES, ...source.STREAMS]) for (const c of w.regCodes ?? []) if (!source.REG_CODES[c]) problems.push(`${w.name}: unknown rule code ${c}`);
/* every code that the official wording spells out, as in "S-19 (Daily limit...", must be in the water's list */
for (const [w, text] of [...source.LAKES.map(l => [l, source.LAKE_REGS[l.midas]]), ...source.STREAMS.map(s => [s, s.regs])])
  for (const [, c] of (text ?? '').matchAll(/(?<![\w-])(S-\d+|[A-Z]{1,3})(?= \()/g))
    if (source.REG_CODES[c] && !w.regCodes?.includes(c)) problems.push(`${w.name}: rule code ${c} is in the wording but not in the list`);
const ids = [...lakes, ...rivers].map(w => w.id);
if (new Set(ids).size !== ids.length) problems.push('a lake and a river share an id');
for (const r of rivers) if (!/^[A-Za-z]{2}\d+$/.test(r.id)) problems.push(`river id ${r.id} cannot be put in a shard`);
for (const name of ['sites', 'dams', 'sections']) for (const f of layers[name]) {
  const [x, y] = f.geometry.coordinates;
  if (!(x > -71.2 && x < -66.8 && y > 42.9 && y < 47.5)) problems.push(`${name}: ${f.properties.title} (${f.properties.owner}) is outside Maine`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

rmSync(out, { recursive: true, force: true });
mkdirSync(out + 'detail', { recursive: true });
const write = (file, data) => writeFileSync(out + file, JSON.stringify(data));
write('index.json', { species, codes: source.REG_CODES, countyBox, lakes, rivers });
write('glyphs.json', glyphs);
write('glyphs-quiet.json', quietGlyphs);
lakeShards.forEach((d, i) => write(`detail/lake-${i}.json`, d));
riverShards.forEach((d, i) => write(`detail/river-${i}.json`, d));
const TILED = ['lakes', 'rivers'], temp = mkdtempSync(join(tmpdir(), 'maine-lakes-'));
let run;
try {
  for (const [name, features] of Object.entries(layers))
    writeFileSync(join(TILED.includes(name) ? temp : out, name + '.geojson'), JSON.stringify({ type: 'FeatureCollection', features }));
  /* it runs inside the output folder because the file records these paths, and it is published */
  /* -r1 and the two no-limit flags keep every water: by default tippecanoe thins out crowded tiles */
  run = spawnSync('tippecanoe', ['-q', '-f', '-o', 'atlas.pmtiles', '-n', 'Maine Lakes', '-N', 'Lake and river outlines', '-Z5', '-z14', '-r1', '--no-feature-limit', '--no-tile-size-limit',
    '--buffer=16', '--simplification=1.5', '--full-detail=13', '--low-detail=12',
    ...TILED.flatMap(n => ['-L', `${n}:${join(temp, n + '.geojson')}`])], { cwd: out, stdio: 'inherit' });
} finally { rmSync(temp, { recursive: true, force: true }); }
if (run.error || run.status) {
  rmSync(out, { recursive: true, force: true }); /* the last good data stays */
  console.error(run.error?.code === 'ENOENT' ? 'tippecanoe is not installed. On a Mac: brew install tippecanoe' : 'tippecanoe could not build the outlines');
  process.exit(1);
}
rmSync(dest, { recursive: true, force: true });
renameSync(out, dest);
writeFileSync(done, '');
console.log(`${lakes.length} lakes, ${rivers.length} rivers, ` + Object.entries(layers).map(([k, v]) => `${v.length} ${k}`).join(', '));
