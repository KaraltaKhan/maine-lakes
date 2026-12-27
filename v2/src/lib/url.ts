import { COUNTIES } from './data';
import { noFilters, type Filters } from './filters';

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const FLAGS = ['all', 'launch', 'principal', 'heritage', 'clean', 'clear', 'book', 'regs', 'dam', 'allRivers'] as const;
const NUMBERS = ['stocked', 'minAcres', 'minDepth'] as const;
const KINDS = ['cold', 'warm', 'mixed', 'none', 'rivers'] as const;

export interface UrlState { filters: Filters; query: string; id: string | null }

export function toParams({ filters: f, query, id }: UrlState, species: string[]): string {
  const p = new URLSearchParams();
  if (id) p.set(/^\d/.test(id) ? 'lake' : 'river', /^\d/.test(id) ? id.padStart(4, '0') : id);
  if (query.trim()) p.set('q', query.trim());
  if (f.species.length) p.set('species', f.species.map(i => slug(species[i])).join('.'));
  if (f.county) p.set('county', slug(f.county));
  if (f.water !== 'all') p.set('water', f.water);
  FLAGS.forEach(k => f[k] && p.set(k, '1'));
  NUMBERS.forEach(k => f[k] && p.set(k, String(f[k])));
  if (f.off.length) p.set('off', f.off.join('.'));
  const s = p.toString();
  return s && '?' + s;
}
/* Anything unknown in the address is ignored. */
export function fromParams(search: string, species: string[]): UrlState {
  const p = new URLSearchParams(search), f = noFilters();
  const slugs = species.map(slug);
  f.species = [...new Set((p.get('species') ?? '').split('.').map(s => slugs.indexOf(s)).filter(i => i >= 0))];
  f.county = COUNTIES.find(c => slug(c) === p.get('county')) ?? '';
  const water = p.get('water');
  if (water === 'lakes' || water === 'rivers') f.water = water;
  FLAGS.forEach(k => { f[k] = p.get(k) === '1'; });
  NUMBERS.forEach(k => { const n = Number(p.get(k)); if (n > 0 && Number.isFinite(n)) f[k] = n; });
  const off = (p.get('off') ?? '').split('.');
  f.off = KINDS.filter(k => off.includes(k));
  const lake = p.get('lake');
  return { filters: f, query: p.get('q') ?? '', id: lake ? lake.replace(/^0+/, '') : p.get('river') };
}
