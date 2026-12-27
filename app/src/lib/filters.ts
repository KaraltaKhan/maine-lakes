import type { Category, Lake, River } from './data';

export type Kind = Category | 'rivers';
export interface Filters {
  species: number[]; all: boolean; county: string; launch: boolean; stocked: number;
  /* lakes only: any of these hides rivers */
  principal: boolean; heritage: boolean; minAcres: number; minDepth: number; clean: boolean; clear: boolean;
  /* rivers only: any of these hides lakes */
  book: boolean; regs: boolean; dam: boolean;
  allRivers: boolean; /* also show rivers with no fishing information */
  off: Kind[]; /* layers switched off */
}
export const noFilters = (): Filters => ({
  species: [], all: false, county: '', launch: false, stocked: 0,
  principal: false, heritage: false, minAcres: 0, minDepth: 0, clean: false, clear: false,
  book: false, regs: false, dam: false, allRivers: false, off: [],
});

export const lakeOnly = (f: Filters) => !!(f.heritage || f.minAcres || f.minDepth || f.clean || f.clear || (f.principal && f.species.length));
export const riverOnly = (f: Filters) => f.book || f.regs || f.dam;
const hasFish = (have: number[], f: Filters) =>
  !f.species.length || (f.all ? f.species.every(s => have.includes(s)) : f.species.some(s => have.includes(s)));
const shared = (w: Lake | River, f: Filters) =>
  (!f.county || w.cty.includes(f.county)) && (!f.launch || !!w.launch) && (!f.stocked || (w.stocked ?? 0) >= f.stocked);

export function lakePasses(l: Lake, f: Filters, isRiverOnly = riverOnly(f)): boolean {
  return !isRiverOnly && !f.off.includes(l.cat) && shared(l, f)
    && hasFish(f.principal ? l.pr : l.sp, f)
    && (!f.minAcres || (l.size ?? 0) >= f.minAcres)
    && (!f.minDepth || (l.depth ?? 0) >= f.minDepth)
    && (!f.clean || l.inv === 'Not infested' || l.inv === 'Eradicated') && (!f.clear || !!l.clear) && (!f.heritage || !!l.heritage);
}
export function riverPasses(r: River, f: Filters, isLakeOnly = lakeOnly(f)): boolean {
  return !isLakeOnly && !f.off.includes('rivers') && shared(r, f) && hasFish(r.sp, f)
    && (!f.book || !!r.book) && (!f.regs || !!r.regs) && (!f.dam || !!r.dam);
}
/* Rivers with no fishing information stay out of the way unless asked for. A search always finds them. */
export const isQuiet = (r: River, f: Filters) => !r.tier && !f.allRivers && !(f.dam && r.dam) && !(f.launch && r.launch);

export function select(lakes: Lake[], rivers: River[], f: Filters, hits: Map<string, number> | null) {
  const isLakeOnly = lakeOnly(f), isRiverOnly = riverOnly(f);
  const l = isRiverOnly ? [] : lakes.filter(x => lakePasses(x, f, false) && (!hits || hits.has(x.id)));
  const r = isLakeOnly ? [] : rivers.filter(x => riverPasses(x, f, false) && (hits ? hits.has(x.id) : !isQuiet(x, f)));
  if (hits) {
    const best = (a: Lake | River, b: Lake | River) => hits.get(b.id)! - hits.get(a.id)!;
    l.sort(best); r.sort(best);
  }
  return { lakes: l, rivers: r };
}
