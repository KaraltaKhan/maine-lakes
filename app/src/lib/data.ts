export type Category = 'cold' | 'warm' | 'mixed' | 'none';
export type LngLat = [number, number]; /* GeoJSON order, used by index.json and the map */
export type LatLng = [number, number]; /* the other way round, used by the points in detail/*.json */
export type Box = [number, number, number, number];

interface Base {
  id: string; name: string; cty: string[]; ll: LngLat; box?: Box;
  size?: number; /* acres for lakes, miles for rivers */
  sp: number[]; stocked?: number; launch?: 1;
  /* all: whole water closed all year. odd/even: open only in odd/even years. some: closed at some times or places */
  closed?: 'all' | 'odd' | 'even' | 'some';
}
export interface Lake extends Base { cat: Category; depth?: number; pr: number[]; inv?: string; clear?: 1; heritage?: 1; aka?: string[] }
export interface River extends Base { tier?: 1; dam?: 1; book?: 1; regs?: 1; approx?: 1 }
export type Water = Lake | River;
export const isLake = (w: Water): w is Lake => 'cat' in w;

export interface Index { release: string; species: string[]; codes: Record<string, string>; countyBox: Record<string, Box>; lakes: Lake[]; rivers: River[] }

export interface Site { ll: LatLng; kind: string; town: string; info: string }
/* an SVG path on a grid w by h; mi is how many miles its longer side covers */
export interface Outline { d: string; w: number; h: number; mi: number }
interface Stocking { stocked?: string[]; lastStocked?: string; totalStocked?: number | null; yearsStocked?: number | null }
/* law book: the PDF page, a doubt about which water a rule covers, and cross-references whose text is not included */
interface Law { page?: number; note?: string; see?: { name: string; id?: string }[] }
export interface LakeDetail extends Stocking, Law {
  outline?: Outline;
  stock?: [species: string, last: string, total: number, years: number][];
  acres: number | null; elev: number | null; type: string; max: number | null; mean: number | null;
  species: [string, string][]; principal: string[]; fishery: string; heritage: string | null; extirpated: string | null;
  wq: string; color: number | null; ph: number | null; alk: number | null; cond: number | null;
  invStatus: string | null; invPresent: string | null; ais: number | null;
  access: string; launches: string[]; regCodes: string[]; sites: Site[]; pdf: string; aka: string[]; regs: string;
}
export interface RiverDetail extends Stocking, Law {
  outline?: Outline;
  order?: number; drain?: number; towns?: string; species?: [string, string, string][];
  wq?: string; wqMiles?: string; bkt?: string; salmonShed?: string; salmonHab?: string; smelt?: string;
  regCodes?: string[]; regs?: string; season?: string; notes?: string; book?: string; atlas?: string;
  sections?: { name: string; ll: LatLng; species: string; season: string; changed: string; page: number; maps: string; size: string; access: string; notes: string; wading: string; boat: string }[];
  dams?: { name: string; town: string; ll: LatLng; fishway: string; breach: string }[];
  sites?: Site[];
}

const SHARDS = 53; /* keep in step with scripts/build-data.mjs */
export const dataUrl = (file: string) => new URL('data/' + file, document.baseURI).href;
/* fetch that gives up after ms, reading the body included */
export function fetchWithin(url: string, ms: number, init?: RequestInit): Promise<Response> {
  const limit = AbortSignal.timeout(ms);
  return fetch(url, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
}
/* a new address for each release: browsers keep pieces of this file, and old and new ones do not fit together */
declare const __RELEASE__: string;
export const atlasUrl = () => dataUrl('atlas.pmtiles') + '?v=' + __RELEASE__;
async function getJson<T>(file: string, init?: RequestInit, ms = 20000): Promise<T> {
  const r = await fetchWithin(dataUrl(file), ms, init);
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return r.json();
}
let loaded = '', latest = ''; /* the release of the index in use, and the newest one seen */
export async function loadIndex() {
  const index = await getJson<Index>('index.json', { cache: 'no-cache' });
  loaded = latest = index.release ?? '';
  return index;
}
export type Glyphs = Record<string, [w: number, h: number, d: string]>;
export const loadGlyphs = (file = 'glyphs.json') => getJson<Glyphs>(file);

/* whether a newer build has been published since the index was loaded */
export async function releaseChanged(): Promise<boolean> {
  if (!loaded) return false;
  try {
    const r = await fetchWithin(dataUrl('release.json'), 10000, { cache: 'no-store' });
    if (!r.ok) return false;
    const { release } = await r.json();
    if (typeof release !== 'string' || !release) return false;
    latest = release;
    return release !== loaded;
  } catch { return false; }
}

const shards = new Map<string, Promise<Record<string, unknown>>>();
const bad = new Set<string>(); /* shards to fetch again past the browser's cache */
export const forgetDetails = () => shards.clear();

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/* the record with its missing lists made empty, or null if it is not a usable record */
function checked(d: unknown, lake: boolean) {
  /* every lake is written with its rule text and species, and every river with its outline */
  if (!isRecord(d) || !(lake ? typeof d.regs === 'string' && Array.isArray(d.species) : 'outline' in d)) return null;
  const out: Record<string, unknown> = { ...d };
  for (const k of ['species', 'regCodes', 'sites', ...(lake ? ['principal', 'launches', 'aka'] : ['dams'])]) {
    if (out[k] != null && !Array.isArray(out[k])) return null;
    out[k] ??= [];
  }
  return out;
}

export async function loadDetail(w: Water): Promise<LakeDetail | RiverDetail> {
  const file = isLake(w) ? `detail/lake-${+w.id % SHARDS}.json` : `detail/river-${+w.id.slice(2) % SHARDS}.json`;
  let shard = shards.get(file);
  if (!shard) {
    shard = getJson<unknown>(file + (latest && '?v=' + latest), bad.has(file) ? { cache: 'reload' } : undefined, 15000).then(s => {
      if (!isRecord(s)) throw new Error(file + ' is not usable');
      return s;
    });
    shards.set(file, shard);
  }
  try {
    const d = checked((await shard)[w.id], isLake(w));
    if (!d) throw new Error('No details for ' + w.id);
    bad.delete(file);
    return d as unknown as LakeDetail | RiverDetail;
  } catch (e) {
    if (shards.get(file) === shard) shards.delete(file); /* so that trying again really does */
    bad.add(file);
    throw e;
  }
}

/* when the state data was compiled, and the years it covers */
export const AS_OF = '2026-12-25';
export const RULES_YEAR = 2026;
/* true once the calendar year in Maine is past the one the rules cover */
export const rulesOutdated = (now = new Date()) => +now.toLocaleDateString('en-US', { year: 'numeric', timeZone: 'America/New_York' }) > RULES_YEAR;
export const STOCKING_FROM = 2010;
export const LAWS_URL = 'https://www.maine.gov/ifw/fishing-boating/fishing/laws-rules/index.html';
export const LAWBOOK_URL = 'https://www1.maine.gov/ifw/docs/25-MDIFW-23-FISHING-LAWBOOK-2026.pdf';
export const LAWS_ALT_URL = 'https://www1.maine.gov/ifw/fishing-boating/fishing/laws-rules/index.html';
export const lawPageUrl = (page?: number) => page ? `${LAWBOOK_URL}#page=${page}` : LAWBOOK_URL;
/* endangered or threatened: no fishing permitted */
export const PROTECTED_SPECIES: string[] = ['Redfin pickerel', 'Swamp darter'];

export function closureOf(w: Water, now = new Date()): { whole: boolean; title: string; text: string } | null {
  if (!w.closed) return null;
  if (w.closed === 'all') return { whole: true, title: 'Closed to all fishing', text: 'The law book closes this whole water to fishing all year.' };
  if (w.closed === 'some') return { whole: false, title: 'Closed at some times or places', text: 'Read the rules before you fish here.' };
  const year = +now.toLocaleDateString('en-US', { year: 'numeric', timeZone: 'America/New_York' });
  const shut = w.closed === 'odd' ? 'even' : 'odd';
  if ((year % 2 ? 'odd' : 'even') === shut) return { whole: true, title: `Closed to all fishing in ${year}`, text: `This water is closed to all fishing in ${shut}-numbered years.` };
  return { whole: false, title: `Closed in ${shut}-numbered years`, text: 'Read the rules for this year’s open season.' };
}
export const fmtDate = (iso: string | undefined) => {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
export const NUMBER_OPTIONS = {
  stocked: [[2025, 'Since 2025'], [2022, 'Since 2022'], [STOCKING_FROM, `Ever (${STOCKING_FROM}+)`]],
  minAcres: [[50, '50+ acres'], [100, '100+ acres'], [500, '500+ acres'], [1000, '1,000+ acres'], [5000, '5,000+ acres']],
  minDepth: [[20, '20+ ft'], [50, '50+ ft'], [100, '100+ ft'], [150, '150+ ft']],
} satisfies Record<string, [number, string][]>;

export const COUNTIES = ['Androscoggin', 'Aroostook', 'Cumberland', 'Franklin', 'Hancock', 'Kennebec', 'Knox', 'Lincoln', 'Oxford', 'Penobscot', 'Piscataquis', 'Sagadahoc', 'Somerset', 'Waldo', 'Washington', 'York'];
export const CATEGORIES: Record<Category, { name: string; color: string }> = {
  cold: { name: 'Coldwater', color: '#327da0' },
  warm: { name: 'Warmwater', color: '#b18b34' },
  mixed: { name: 'Mixed', color: '#28634b' },
  none: { name: 'No principal fishery', color: '#74838a' },
};
export const sizeOf = (w: Water) => w.size == null ? '' : isLake(w) ? fmtAcres(w.size) + ' ac' : w.size + ' mi';
export const colorOf = (w: Water) => isLake(w) ? CATEGORIES[w.cat].color : 'var(--river)';
export const fmt = (n: number) => n.toLocaleString('en-US');
/* one decimal under 10 acres; a tiny nonzero area never reads as 0.0, and 9.95+ reads as 10 */
export const fmtAcres = (n: number) => n >= 9.95 ? fmt(Math.round(n)) : n > 0 && n < 0.05 ? '<0.1' : n.toFixed(1);
export const plural = (n: number, one: string, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`;
export const midas = (id: string) => id.padStart(4, '0');
export const idLabel = (w: Water) => [isLake(w) ? 'MIDAS ' + midas(w.id) : w.id, sizeOf(w)].filter(Boolean).join(' · ');
