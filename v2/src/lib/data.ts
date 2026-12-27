export type Category = 'cold' | 'warm' | 'mixed' | 'none';
export type LngLat = [number, number]; /* GeoJSON order, used by index.json and the map */
export type LatLng = [number, number]; /* the other way round, used by the points in detail/*.json */
export type Box = [number, number, number, number];

interface Base {
  id: string; name: string; cty: string[]; ll: LngLat; box?: Box;
  size?: number; /* acres for lakes, miles for rivers */
  sp: number[]; stocked?: number; launch?: 1;
}
export interface Lake extends Base { cat: Category; depth?: number; pr: number[]; inv?: string; clear?: 1; heritage?: 1; aka?: string[] }
export interface River extends Base { tier?: 1; dam?: 1; book?: 1; regs?: 1; approx?: 1 }
export type Water = Lake | River;
export const isLake = (w: Water): w is Lake => 'cat' in w;

export interface Index { species: string[]; codes: Record<string, string>; countyBox: Record<string, Box>; lakes: Lake[]; rivers: River[] }

export interface Site { ll: LatLng; kind: string; town: string; info: string }
/* an SVG path on a grid w by h; mi is how many miles its longer side covers */
export interface Outline { d: string; w: number; h: number; mi: number }
interface Stocking { stocked?: string[]; lastStocked?: string; totalStocked?: number | null; yearsStocked?: number | null }
export interface LakeDetail extends Stocking {
  outline?: Outline;
  acres: number | null; elev: number | null; type: string; max: number | null; mean: number | null;
  species: [string, string][]; principal: string[]; fishery: string; heritage: string | null; extirpated: string | null;
  wq: string; color: number | null; ph: number | null; alk: number | null; cond: number | null;
  invStatus: string | null; invPresent: string | null; ais: number | null;
  access: string; launches: string[]; regCodes: string[]; sites: Site[]; pdf: string; aka: string[]; regs: string;
}
export interface RiverDetail extends Stocking {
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
async function getJson<T>(file: string): Promise<T> {
  const r = await fetch(dataUrl(file));
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return r.json();
}
export const loadIndex = () => getJson<Index>('index.json');
export type Glyphs = Record<string, [w: number, h: number, d: string]>;
export const loadGlyphs = (file = 'glyphs.json') => getJson<Glyphs>(file);

const shards = new Map<string, Promise<Record<string, unknown>>>();
export async function loadDetail(w: Water): Promise<LakeDetail | RiverDetail> {
  const file = isLake(w) ? `detail/lake-${+w.id % SHARDS}.json` : `detail/river-${+w.id.slice(2) % SHARDS}.json`;
  let shard = shards.get(file);
  if (!shard) {
    shard = getJson<Record<string, unknown>>(file);
    shards.set(file, shard);
    shard.catch(() => shards.delete(file)); /* so that trying again really does */
  }
  const d = (await shard)[w.id];
  if (!d) throw new Error('No details for ' + w.id);
  return d as LakeDetail | RiverDetail;
}

/* when the state data was compiled, and the years it covers */
export const AS_OF = '2026-12-25';
export const RULES_YEAR = 2026;
/* true once the calendar year in Maine is past the one the rules cover */
export const rulesOutdated = (now = new Date()) => +now.toLocaleDateString('en-US', { year: 'numeric', timeZone: 'America/New_York' }) > RULES_YEAR;
export const STOCKING_FROM = 2010;
export const LAWS_URL = 'https://www.maine.gov/ifw/fishing-boating/fishing/laws-rules/index.html';
export const LAWBOOK_URL = 'https://www1.maine.gov/ifw/docs/25-MDIFW-23-FISHING-LAWBOOK-2026.pdf';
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
