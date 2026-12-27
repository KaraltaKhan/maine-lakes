import { CATEGORIES, fmt, isLake, loadIndex, type Box, type Index, type LngLat, type Water } from './data';
import { noFilters, select, type Filters } from './filters';
import { buildSearch } from './search';
import { fromParams, toParams } from './url';

export type Section = 'explore' | 'species' | 'access' | 'layers';
export type BaseId = 'field' | 'topo' | 'street' | 'satellite' | 'dark';
export type Snap = 'peek' | 'half' | 'full';
export const MAINE: Box = [-71.1, 42.95, -66.9, 47.47];

const cameraInUrl = !!location.hash; /* read now: the map writes its own hash as soon as it starts */
const mobile = matchMedia('(max-width:1024px)');

class AppState {
  index = $state.raw<Index | null>(null);
  failed = $state(false);
  filters = $state<Filters>(noFilters());
  query = $state('');
  selected = $state.raw<Water | null>(null);
  section = $state<Section | null>(mobile.matches ? null : 'explore');
  list = $state<'lakes' | 'rivers'>('lakes');
  snap = $state<Snap>('half');
  base = $state<BaseId>('field');
  marks = $state({ labels: true, sites: true, sections: true, dams: true });
  mobile = $state(mobile.matches);
  toast = $state('');
  /* where the map should go next; a new object each time, so the same place can be asked for twice */
  target = $state.raw<{ box: Box; maxZoom: number } | null>(null);

  #search = $derived(this.index ? buildSearch(this.index) : null);
  #hits = $derived(this.query.trim() && this.#search ? this.#search(this.query) : null);
  matches = $derived(this.index ? select(this.index.lakes, this.index.rivers, this.filters, this.#hits) : { lakes: [], rivers: [] });
  summary = $derived.by(() => {
    const l = this.matches.lakes.length, r = this.matches.rivers.length, w = this.filters.water;
    const lakes = `${fmt(l)} ${l === 1 ? 'lake' : 'lakes'}`, rivers = `${fmt(r)} ${r === 1 ? 'river' : 'rivers'}`;
    return !this.index ? 'Loading waters…' : w === 'lakes' ? lakes : w === 'rivers' ? rivers : `${lakes}, ${rivers}`;
  });

  constructor() {
    mobile.addEventListener('change', () => { this.mobile = mobile.matches; });
    addEventListener('popstate', () => this.#readUrl());
  }
  async load() {
    this.failed = false;
    try {
      this.index = await loadIndex();
      this.#readUrl();
      if (this.selected && !cameraInUrl) this.show(this.selected);
      if (this.query) this.settleList();
    } catch (e) { console.error(e); this.failed = true; }
  }
  #readUrl() {
    if (!this.index) return;
    const s = fromParams(location.search, this.index.species);
    this.filters = s.filters; this.query = s.query;
    this.selected = this.find(s.id);
  }
  writeUrl(push = false) {
    if (!this.index) return;
    const next = toParams({ filters: this.filters, query: this.query, id: this.selected?.id ?? null }, this.index.species);
    if (next === location.search) return;
    history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + next + location.hash);
  }
  find(id: string | null): Water | null {
    if (!id || !this.index) return null;
    return (/^\d/.test(id) ? this.index.lakes : this.index.rivers).find((w: Water) => w.id === id) ?? null;
  }
  open(w: Water | null) {
    if (!w) return;
    this.selected = w;
    if (this.mobile) this.section = null;
    this.writeUrl(true);
    this.show(w);
  }
  close() { this.selected = null; this.writeUrl(true); }
  show(w: Water) { this.target = { box: w.box ?? this.#at(w.ll), maxZoom: isLake(w) ? 14 : 13 }; }
  goTo(ll: LngLat, maxZoom = 15) { this.target = { box: this.#at(ll), maxZoom }; }
  #at = ([x, y]: LngLat): Box => [x, y, x, y];
  setCounty(c: string) {
    this.filters.county = c;
    if (this.selected && c && !this.selected.cty.includes(c)) this.close();
    this.target = { box: (c && this.index?.countyBox[c]) || MAINE, maxZoom: 11 };
  }
  zoomToMatches() {
    const only = this.section === 'explore' ? this.list : null;
    const all: Water[] = [...(only === 'rivers' ? [] : this.matches.lakes), ...(only === 'lakes' ? [] : this.matches.rivers)];
    if (!all.length) return;
    const xs = all.map(w => w.ll[0]), ys = all.map(w => w.ll[1]);
    if (this.mobile) this.section = null;
    this.target = { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], maxZoom: 12 };
  }
  /* show whichever list has results */
  settleList() {
    const { lakes, rivers } = this.matches;
    if (this.list === 'lakes' ? !lakes.length && rivers.length : !rivers.length && lakes.length) this.list = this.list === 'lakes' ? 'rivers' : 'lakes';
  }
  toggleSpecies(i: number) {
    const s = this.filters.species;
    this.filters.species = s.includes(i) ? s.filter(x => x !== i) : [...s, i];
  }
  reset() { const moved = !!this.filters.county; this.filters = noFilters(); this.query = ''; if (moved) this.target = { box: MAINE, maxZoom: 11 }; }

  /* every active filter with the way to remove it */
  active = $derived.by(() => {
    const f = this.filters, out: { label: string; off: () => void }[] = [];
    const add = (on: unknown, label: string, off: () => void) => { if (on) out.push({ label, off }); };
    f.species.forEach(i => add(true, this.index?.species[i] ?? '', () => this.toggleSpecies(i)));
    add(f.species.length > 1 && f.all, 'All selected fish', () => { f.all = false; });
    add(f.species.length && f.principal, 'Principal fishery', () => { f.principal = false; });
    add(f.county, f.county + ' County', () => this.setCounty(''));
    add(f.water !== 'all', f.water === 'lakes' ? 'Lakes only' : 'Rivers only', () => { f.water = 'all'; });
    add(f.launch, 'Public access', () => { f.launch = false; });
    add(f.heritage, 'Native brook trout', () => { f.heritage = false; });
    add(f.stocked, 'Stocked since ' + f.stocked, () => { f.stocked = 0; });
    add(f.minAcres, fmt(f.minAcres) + '+ acres', () => { f.minAcres = 0; });
    add(f.minDepth, f.minDepth + '+ ft deep', () => { f.minDepth = 0; });
    add(f.clean, 'No invasive plants', () => { f.clean = false; });
    add(f.clear, 'Crystal-clear water', () => { f.clear = false; });
    add(f.allRivers, 'All named rivers', () => { f.allRivers = false; });
    add(f.book, 'Guide-book rivers', () => { f.book = false; });
    add(f.regs, 'Rivers with special rules', () => { f.regs = false; });
    add(f.dam, 'Rivers with a dam', () => { f.dam = false; });
    f.off.forEach(k => add(true, (k === 'rivers' ? 'Rivers' : CATEGORIES[k].many) + ' hidden', () => { f.off = f.off.filter(x => x !== k); }));
    return out;
  });
}
export const app = new AppState();
