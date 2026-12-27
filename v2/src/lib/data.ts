export type Category = 'cold' | 'warm' | 'mixed' | 'none';
export type LngLat = [number, number];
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

export interface Site { ll: [number, number]; kind: string; town: string; info: string }
interface Stocking { stocked?: string[]; lastStocked?: string; totalStocked?: number | null; yearsStocked?: number | null }
export interface LakeDetail extends Stocking {
  acres: number | null; elev: number | null; type: string; max: number | null; mean: number | null;
  species: [string, string][]; principal: string[]; fishery: string; heritage: string | null; extirpated: string | null;
  wq: string; color: number | null; ph: number | null; alk: number | null; cond: number | null;
  invStatus: string | null; invPresent: string | null; ais: number | null;
  access: string; launches: string[]; regCodes: string[]; sites: Site[]; pdf: string; aka: string[]; regs: string;
}
export interface RiverDetail extends Stocking {
  order?: number; drain?: number; towns?: string; species?: [string, string, string][];
  wq?: string; wqMiles?: string; bkt?: string; salmonShed?: string; salmonHab?: string; smelt?: string;
  regCodes?: string[]; regs?: string; season?: string; notes?: string; book?: string; atlas?: string;
  sections?: { name: string; ll: [number, number]; species: string; season: string; changed: string }[];
  dams?: { name: string; town: string; ll: [number, number]; fishway: string; breach: string }[];
  sites?: Site[];
}

const SHARDS = 50; /* keep in step with scripts/build-data.mjs */
export const dataUrl = (file: string) => new URL('data/' + file, document.baseURI).href;
async function getJson<T>(file: string): Promise<T> {
  const r = await fetch(dataUrl(file));
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return r.json();
}
export const loadIndex = () => getJson<Index>('index.json');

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

export const COUNTIES = ['Androscoggin', 'Aroostook', 'Cumberland', 'Franklin', 'Hancock', 'Kennebec', 'Knox', 'Lincoln', 'Oxford', 'Penobscot', 'Piscataquis', 'Sagadahoc', 'Somerset', 'Waldo', 'Washington', 'York'];
export const CATEGORIES: Record<Category, { many: string; one: string; color: string }> = {
  cold: { many: 'Coldwater fisheries', one: 'Coldwater fishery', color: '#327DA0' },
  warm: { many: 'Warmwater fisheries', one: 'Warmwater fishery', color: '#AE913B' },
  mixed: { many: 'Mixed fisheries', one: 'Mixed fishery', color: '#24553F' },
  none: { many: 'No principal fishery', one: 'No principal fishery', color: '#74838A' },
};
export const fmt = (n: number) => n.toLocaleString('en-US');
export const plural = (n: number, one: string, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`;
export const midas = (id: string) => id.padStart(4, '0');
