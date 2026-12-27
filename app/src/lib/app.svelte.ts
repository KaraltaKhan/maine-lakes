import { CATEGORIES, fmt, isLake, loadGlyphs, loadIndex, type Box, type Category, type Glyphs, type Index, type Lake, type LngLat, type Water } from './data';
import { noFilters, select, type Filters, type Kind } from './filters';
import { loadPrefs, savePrefs } from './prefs.svelte';
import { buildSearch } from './search';
import { fromParams, toParams } from './url';

export type Section = 'explore' | 'species' | 'access' | 'layers' | 'more';
export type BaseId = 'field' | 'topo' | 'street' | 'satellite' | 'dark';
export type Snap = 'peek' | 'half' | 'full';
export type Sort = 'size' | 'az' | 'depth' | 'best';
export type Dialog = 'share' | 'about' | 'cookies' | LegalPage;
export type LegalPage = 'privacy' | 'cookiepolicy' | 'us' | 'california' | 'eu' | 'other' | 'terms' | 'access' | 'licenses';
const noMarks = () => ({ labels: true, sites: false, sections: false, dams: false });
/* what has to be off for each kind of water to show at all */
const ONLY_OTHER = {
  lakes: { book: false, regs: false, dam: false },
  rivers: { heritage: false, minAcres: 0, minDepth: 0, clean: false, clear: false, principal: false },
};
const CATS: Kind[] = ['cold', 'warm', 'mixed', 'none'];
export const MAINE: Box = [-71.1, 42.95, -66.9, 47.47];

const cameraInUrl = !!location.hash; /* read now: the map writes its own hash as soon as it starts */
const mobile = matchMedia('(max-width:1024px)');

class AppState {
  index = $state.raw<Index | null>(null);
  glyphs = $state.raw<Glyphs>({});
  failed = $state(false);
  filters = $state<Filters>(noFilters());
  query = $state('');
  selected = $state.raw<Water | null>(null);
  hovered = $state.raw<Water | null>(null);
  section = $state<Section>('explore');
  panelOpen = $state(!mobile.matches);
  filtersOpen = $state(false);
  legendOpen = $state(!mobile.matches);
  full = $state(false);
  dialog = $state<Dialog | null>(null);
  sort = $state<Sort>('size');
  tab = $state(0); /* of the details: overview, regulations, stocking, access */
  list = $state<'lakes' | 'rivers'>('lakes');
  snap = $state<Snap>('half');
  base = $state<BaseId>('field');
  marks = $state(noMarks());
  mobile = $state(mobile.matches);
  toast = $state('');
  toastId = $state(0);
  /* where the map should go next; a new object each time, so the same place can be asked for twice */
  target = $state.raw<{ box: Box; maxZoom: number } | 'start' | null>(null);

  #search = $derived(this.index ? buildSearch(this.index) : null);
  #hits = $derived(this.query.trim() && this.#search ? this.#search(this.query) : null);
  matches = $derived(this.index ? select(this.index.lakes, this.index.rivers, this.filters, this.#hits) : { lakes: [], rivers: [] });
  /* the best few hits, lakes and rivers together */
  suggestions = $derived.by((): Water[] => {
    const hits = this.#hits;
    if (!hits) return [];
    return [...this.matches.lakes.slice(0, 6), ...this.matches.rivers.slice(0, 6)].sort((a, b) => hits.get(b.id)! - hits.get(a.id)!).slice(0, 6);
  });
  summary = $derived.by(() => {
    const l = this.matches.lakes.length, r = this.matches.rivers.length;
    return !this.index ? 'Loading waters…' : `${fmt(l)} ${l === 1 ? 'lake' : 'lakes'}, ${fmt(r)} ${r === 1 ? 'river' : 'rivers'}`;
  });
  /* facts about the whole state, worked out once */
  #byId = $derived(new Map<string, Water>(this.index ? [...this.index.lakes, ...this.index.rivers].map(w => [w.id, w]) : []));
  deepest = $derived(this.index?.lakes.reduce((a, b) => (b.depth ?? 0) > (a.depth ?? 0) ? b : a) as Lake | undefined);
  counts = $derived.by(() => {
    const lakes: number[] = [], rivers: number[] = [];
    const cat: Record<Category, number> = { cold: 0, warm: 0, mixed: 0, none: 0 };
    this.index?.lakes.forEach(l => { cat[l.cat]++; l.sp.forEach(i => { lakes[i] = (lakes[i] ?? 0) + 1; }); });
    this.index?.rivers.forEach(r => r.sp.forEach(i => { rivers[i] = (rivers[i] ?? 0) + 1; }));
    return { lakes, rivers, cat };
  });
  #loading = false;
  #quiet = false;

  constructor() {
    mobile.addEventListener('change', () => {
      this.mobile = mobile.matches;
      this.panelOpen = this.legendOpen = !mobile.matches; /* never open a panel over the map unasked */
      if (!mobile.matches && this.section === 'more') this.section = 'explore';
    });
    const saved = loadPrefs();
    if (saved) {
      this.base = saved.base; this.marks = { ...this.marks, ...saved.marks };
      if (!location.search) this.filters.off = saved.off;
    }
    $effect.root(() => { $effect(() => savePrefs({ base: this.base, marks: { ...this.marks }, off: [...this.filters.off] })); });
    addEventListener('popstate', () => this.#travel());
  }
  async load() {
    if (this.#loading || this.index) return;
    this.#loading = true;
    this.failed = false;
    try {
      if (!Object.keys(this.glyphs).length) loadGlyphs().then(g => { this.glyphs = { ...this.glyphs, ...g }; }, e => console.warn(e)); /* the lists work without them */
      const index = await loadIndex();
      const early = { query: this.query, filters: this.filters }, none = noFilters();
      this.index = index;
      this.#readUrl();
      /* what was entered while the data loaded wins over the address */
      if (early.query) this.query = early.query;
      const picked = Object.entries(early.filters).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(none[k as keyof Filters]));
      if (picked.length) this.filters = { ...this.filters, ...Object.fromEntries(picked) };
      if (early.filters.county && !this.selected) this.setCounty(early.filters.county);
      if (this.selected && !cameraInUrl) this.show(this.selected);
      if (this.query) { this.sort = 'best'; this.settleList(); }
    } catch (e) { console.error(e); this.failed = true; }
    finally { this.#loading = false; }
  }
  /* outlines of rivers with no fishing information, fetched when one is first listed */
  loadQuietGlyphs() {
    if (this.#quiet) return;
    this.#quiet = true;
    loadGlyphs('glyphs-quiet.json').then(g => { this.glyphs = { ...this.glyphs, ...g }; }, e => { this.#quiet = false; console.warn(e); });
  }
  #readUrl() {
    if (!this.index) return;
    const s = fromParams(location.search, this.index.species);
    this.filters = s.filters; this.query = s.query;
    this.selected = this.find(s.id);
  }
  /* Back and Forward change the water and bring the map along; the search and filters stay as they are */
  #travel() {
    if (!this.index) return;
    const before = this.selected;
    this.selected = this.find(fromParams(location.search, this.index.species).id);
    this.writeUrl();
    if (this.selected && this.selected !== before) this.show(this.selected);
  }
  writeUrl(push = false) {
    if (!this.index) return;
    const next = toParams({ filters: this.filters, query: this.query, id: this.selected?.id ?? null }, this.index.species);
    if (next === location.search) return;
    history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + next + location.hash);
  }
  notify(msg: string) { this.toast = msg; this.toastId++; }
  find(id: string | null): Water | null { return (id && this.#byId.get(id)) || null; }
  open(w: Water | null) {
    if (!w) return;
    this.selected = w;
    if (this.mobile) this.panelOpen = false;
    this.filtersOpen = false;
    this.snap = 'half'; this.tab = 0;
    this.list = isLake(w) ? 'lakes' : 'rivers';
    this.writeUrl(true);
    this.show(w);
  }
  close(push = true) { this.selected = null; this.writeUrl(push); }
  show(w: Water) { this.target = { box: w.box ?? this.#at(w.ll), maxZoom: isLake(w) ? 14 : 13 }; }
  goTo(ll: LngLat, maxZoom = 15) { this.target = { box: this.#at(ll), maxZoom }; }
  #at = ([x, y]: LngLat): Box => [x, y, x, y];
  setCounty(c: string) {
    this.filters.county = c;
    if (this.selected && c && !this.selected.cty.includes(c)) this.close(false);
    this.target = { box: (c && this.index?.countyBox[c]) || MAINE, maxZoom: 11 };
  }
  zoomToMatches() {
    const all: Water[] = [...this.matches.lakes, ...this.matches.rivers];
    if (!all.length) return;
    const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const w of all) {
      const [x0, y0, x1, y1] = w.box ?? this.#at(w.ll);
      box[0] = Math.min(box[0], x0); box[1] = Math.min(box[1], y0); box[2] = Math.max(box[2], x1); box[3] = Math.max(box[3], y1);
    }
    if (this.mobile) this.panelOpen = false;
    this.target = { box, maxZoom: 12 };
  }
  /* show the list with the best hit */
  settleList() {
    const { lakes, rivers } = this.matches, hits = this.#hits;
    const best = (w: Water | undefined) => w ? hits?.get(w.id) ?? 0 : -1;
    const l = best(lakes[0]), r = best(rivers[0]);
    if (l !== r) this.list = r > l ? 'rivers' : 'lakes';
  }
  toggleSpecies(i: number) {
    const s = this.filters.species;
    this.filters.species = s.includes(i) ? s.filter(x => x !== i) : [...s, i];
    if (!this.filters.species.length) this.filters.principal = false;
  }
  /* back to how the atlas starts */
  reset() {
    this.filters = noFilters(); this.query = ''; this.sort = 'size'; this.list = 'lakes';
    this.base = 'field'; this.marks = noMarks(); this.filtersOpen = false;
    if (this.selected) this.close();
    this.target = 'start';
  }
  go(section: Section) {
    this.filtersOpen = false;
    if (this.mobile && this.selected) this.close();
    this.panelOpen = !(this.panelOpen && this.section === section);
    this.section = section;
  }
  /* switch on a filter that only lakes, or only rivers, can pass: the other kind's own filters would leave nothing */
  only(kind: 'lakes' | 'rivers', change: Partial<Filters>) {
    const f = this.filters;
    if (Object.values(change).some(Boolean)) {
      Object.assign(f, ONLY_OTHER[kind]);
      if (this.kind && this.kind !== kind) this.setKind('');
      this.list = kind;
    }
    Object.assign(f, change);
  }
  /* '' for all waters */
  get kind(): '' | 'lakes' | 'rivers' {
    const off = this.filters.off;
    return CATS.every(k => off.includes(k)) ? 'rivers' : off.length === 1 && off[0] === 'rivers' ? 'lakes' : '';
  }
  setKind(k: '' | 'lakes' | 'rivers') {
    this.filters.off = k === 'lakes' ? ['rivers'] : k === 'rivers' ? [...CATS] : [];
    if (k) { Object.assign(this.filters, ONLY_OTHER[k]); this.list = k; }
  }
  setOff(k: Kind, show: boolean) { const off = this.filters.off; this.filters.off = show ? off.filter(x => x !== k) : [...off, k]; }

  /* every active filter with the way to remove it */
  active = $derived.by(() => {
    const f = this.filters, out: { label: string; off: () => void }[] = [];
    const add = (on: unknown, label: string, off: () => void) => { if (on) out.push({ label, off }); };
    f.species.forEach(i => add(true, this.index?.species[i] ?? '', () => this.toggleSpecies(i)));
    add(f.species.length > 1 && f.all, 'All selected fish', () => { f.all = false; });
    add(f.species.length && f.principal, 'Principal fishery', () => { f.principal = false; });
    add(f.county, f.county + ' County', () => this.setCounty(''));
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
    f.off.forEach(k => add(true, (k === 'rivers' ? 'Rivers' : CATEGORIES[k].name) + ' hidden', () => { f.off = f.off.filter(x => x !== k); }));
    return out;
  });
}
export const app = new AppState();
