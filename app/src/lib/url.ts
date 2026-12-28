import type { BaseId } from './app.svelte';
import { COUNTIES, NUMBER_OPTIONS } from './data';
import { noFilters, type Filters } from './filters';
import type { Prefs } from './prefs.svelte';

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const FLAGS = ['all', 'launch', 'principal', 'heritage', 'clean', 'clear', 'book', 'regs', 'dam', 'allRivers'] as const;
const NUMBERS = ['stocked', 'minAcres', 'minDepth'] as const;
const KINDS = ['cold', 'warm', 'mixed', 'none', 'rivers'] as const;

const BASES: BaseId[] = ['field', 'topo', 'street', 'satellite', 'dark'];
const MARKS = ['labels', 'sites', 'sections', 'dams'] as const;

export interface UrlState { filters: Filters; query: string; id: string | null; base?: BaseId; marks?: Prefs['marks']; list?: 'lakes' | 'rivers' }

/* links made by the first atlas, in today's keys */
function upgrade(search: string): URLSearchParams {
  const p = new URLSearchParams(search);
  const move = (from: string, to: string, value = p.get(from)) => { if (p.has(from) && !p.has(to) && value) p.set(to, value); };
  const water = p.get('water');
  if (water && /^\d+$/.test(water)) move('water', 'lake'); /* its river ids cannot be matched */
  move('fish', 'species', p.get('fish')?.split(/\||,(?! )/).map(slug).join('.'));
  if (p.has('county')) p.set('county', slug(p.get('county')!));
  move('native', 'heritage'); move('plants', 'clean'); move('guide', 'book'); move('special', 'regs'); move('extra', 'allRivers');
  move('stock', 'stocked'); move('acres', 'minAcres'); move('depth', 'minDepth');
  move('type', 'off', p.get('type') === 'lake' ? 'rivers' : p.get('type') === 'river' ? 'cold.warm.mixed.none' : '');
  const hidden = KINDS.filter(k => p.get('l_' + (k === 'rivers' ? 'river' : k)) === '0');
  if (hidden.length && !p.has('off')) p.set('off', hidden.join('.'));
  move('l_base', 'base', p.get('l_base')?.toLowerCase());
  const old = { labels: 'l_names', sites: 'l_launch', sections: 'l_sections', dams: 'l_dam' };
  if (!p.has('marks') && MARKS.some(k => p.has(old[k]))) {
    p.set('marks', MARKS.filter(k => p.has(old[k]) ? p.get(old[k]) === '1' : k === 'labels').join('.'));
  }
  return p;
}

export function toParams({ filters: f, query, id, base, marks }: UrlState, species: string[]): string {
  const p = new URLSearchParams();
  if (id) p.set(/^\d/.test(id) ? 'lake' : 'river', /^\d/.test(id) ? id.padStart(4, '0') : id);
  if (query.trim()) p.set('q', query.trim());
  if (f.species.length) p.set('species', f.species.map(i => slug(species[i])).join('.'));
  if (f.county) p.set('county', slug(f.county));
  /* a flag that changes nothing stays out of the address */
  const idle = { all: f.species.length < 2, principal: !f.species.length } as Partial<Record<typeof FLAGS[number], boolean>>;
  FLAGS.forEach(k => f[k] && !idle[k] && p.set(k, '1'));
  NUMBERS.forEach(k => f[k] && p.set(k, String(f[k])));
  if (f.off.length) p.set('off', f.off.join('.'));
  if (base) p.set('base', base);
  if (marks) p.set('marks', MARKS.filter(k => marks[k]).join('.'));
  const s = p.toString();
  return s && '?' + s;
}
/* Anything unknown in the address is ignored. */
export function fromParams(search: string, species: string[]): UrlState {
  const p = upgrade(search), f = noFilters();
  const slugs = species.map(slug);
  f.species = [...new Set((p.get('species') ?? '').split('.').map(s => slugs.indexOf(s)).filter(i => i >= 0))];
  f.county = COUNTIES.find(c => slug(c) === p.get('county')) ?? '';
  FLAGS.forEach(k => { f[k] = p.get(k) === '1'; });
  NUMBERS.forEach(k => { const n = Number(p.get(k)); if (NUMBER_OPTIONS[k].some(([v]) => v === n)) f[k] = n; });
  if (!f.species.length) f.principal = false;
  const off = (p.get('off') ?? '').split('.');
  f.off = KINDS.filter(k => off.includes(k));
  const lake = p.get('lake');
  const out: UrlState = { filters: f, query: p.get('q') ?? '', id: (lake ? lake.replace(/^0+/, '') : p.get('river')) || null };
  const base = BASES.find(b => b === p.get('base')), marks = p.get('marks')?.split('.');
  if (base) out.base = base;
  if (marks) out.marks = Object.fromEntries(MARKS.map(k => [k, marks.includes(k)])) as Prefs['marks'];
  if (p.get('list') === 'river') out.list = 'rivers';
  return out;
}
