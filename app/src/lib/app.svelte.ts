import { CATEGORIES, forgetDetails, fmt, isLake, loadGlyphs, loadIndex, PROTECTED_SPECIES, releaseChanged, type Box, type Category, type Glyphs, type Index, type LngLat, type Water } from './data';
import { noFilters, select, type Filters, type Kind } from './filters';
import { loadPrefs, savePrefs } from './prefs.svelte';
import { buildSearch } from './search';
import { fromParams, toParams } from './url';

export interface Point { ll: LngLat; title: string; kind: 'site' | 'dam' | 'section'; owner: string }
export type From = 'list' | 'map' | 'search' | 'link';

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
const RECHECK = 10 * 60000; /* how often a returning tab asks for a new data release */
const LINKED = ['base', 'marks', 'off'] as const;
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
  point = $state.raw<Point | null>(null); /* a launch, dam or section being shown on the map */
  openedFrom: From = 'map';
  listScroll = 0;
  resets = $state(0);
  mapOk = $state(true);
  located = $state.raw<LngLat | null>(null);
  slash = $state(true); /* the "/" shortcut */
  /* settings that came with the address: not saved unless then changed */
  #link: Partial<Record<typeof LINKED[number], { set: string; keep: unknown }>> = {};
  #saved = loadPrefs();
  #checked = 0;

  #search = $derived(this.index ? buildSearch(this.index) : null);
  #hits = $derived(this.query.trim() && this.#search ? this.#search(this.query) : null);
  /* names that more than one water in the same county goes by */
  #twins = $derived.by(() => {
    const seen = new Set<string>(), twice = new Set<string>();
    this.#byId.forEach(w => { const k = w.name + '|' + w.cty.join(); (seen.has(k) ? twice : seen).add(k); });
    return twice;
  });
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
    const saved = this.#saved;
    if (saved) {
      this.base = saved.base; this.marks = { ...this.marks, ...saved.marks };
      this.filters.off = saved.off; this.slash = saved.slash !== false;
    }
    const url = fromParams(location.search, []);
    if (url.base) { this.#link.base = { set: JSON.stringify(url.base), keep: this.base }; this.base = url.base; }
    if (url.marks) { this.#link.marks = { set: JSON.stringify(url.marks), keep: { ...this.marks } }; this.marks = url.marks; }
    $effect.root(() => { $effect(() => this.#save()); });
    addEventListener('popstate', () => this.#travel());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.#refresh(); });
  }
  #save() {
    const now = { base: this.base, marks: { ...this.marks }, off: [...this.filters.off], slash: this.slash };
    const out: Record<string, unknown> = { ...now };
    for (const k of LINKED) {
      const link = this.#link[k];
      if (!link) continue;
      if (JSON.stringify(now[k]) === link.set) out[k] = link.keep; else delete this.#link[k];
    }
    savePrefs(out as unknown as Parameters<typeof savePrefs>[0]);
  }
  /* a tab left open picks up corrected data */
  async #refresh() {
    if (!this.index || Date.now() - this.#checked < RECHECK) return;
    this.#checked = Date.now();
    if (!await releaseChanged()) return;
    forgetDetails();
    try {
      const index = await loadIndex(), old = this.index.species, id = this.selected?.id ?? null;
      this.filters.species = this.filters.species.map(i => index.species.indexOf(old[i])).filter(i => i >= 0);
      this.index = index;
      this.hovered = null;
      this.selected = this.find(id);
      this.#warm();
    } catch (e) { console.warn(e); this.#checked = 0; }
  }
  /* the search index is built in small steps, so that typing does not wait for all of it */
  #warm() { setTimeout(() => this.#search?.warm(), 100); }
  async load() {
    if (this.#loading || this.index) return;
    this.#loading = true;
    this.failed = false;
    try {
      const index = await loadIndex();
      const early = { query: this.query, filters: this.filters }, none = noFilters();
      this.index = index;
      /* after the index, so that the outlines do not hold it up; the lists work without them */
      if (!Object.keys(this.glyphs).length) setTimeout(() => loadGlyphs().then(g => { this.glyphs = { ...this.glyphs, ...g }; }, e => console.warn(e)));
      this.#readUrl();
      this.#warm();
      /* what was entered while the data loaded wins over the address */
      if (early.query) this.query = early.query;
      const picked = Object.entries(early.filters).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(none[k as keyof Filters]));
      if (picked.length) this.filters = { ...this.filters, ...Object.fromEntries(picked) };
      if (early.filters.county && !this.selected) this.setCounty(early.filters.county);
      if (this.selected) this.openedFrom = 'link';
      if (this.query) this.sort = 'best';
      /* the list that holds the selected water, else one that is not empty */
      const { lakes, rivers } = this.matches;
      if (this.selected) this.list = isLake(this.selected) ? 'lakes' : 'rivers';
      else if (this.query) this.settleList();
      else if (!lakes.length && rivers.length) this.list = 'rivers';
      else if (!rivers.length && lakes.length) this.list = 'lakes';
      const only = !this.selected && this.query && lakes.length + rivers.length === 1 ? lakes[0] ?? rivers[0] : null;
      if (!cameraInUrl && (this.selected || only)) this.show((this.selected ?? only)!);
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
    /* hidden layers come from the address if it names any, else from what was saved */
    const kept = this.#saved?.off ?? [];
    if (s.filters.off.length) this.#link.off = { set: JSON.stringify(s.filters.off), keep: kept };
    else s.filters.off = [...kept];
    /* a flag with nothing to show is ignored */
    if (!this.index.rivers.some(r => r.book)) s.filters.book = false;
    this.filters = s.filters; this.query = s.query;
    if (s.list) this.list = s.list;
    this.selected = this.find(s.id);
  }
  /* Back and Forward change the water and bring the map along; the search and filters stay as they are */
  #travel() {
    if (!this.index) return;
    const before = this.selected, url = fromParams(location.search, this.index.species);
    this.selected = this.find(url.id);
    if (this.selected !== before) {
      this.point = null;
      if (this.mobile) this.panelOpen = !this.selected && this.openedFrom === 'list';
    }
    /* a search that does not hold the water would contradict it */
    if (this.selected && this.query && !this.#hits?.has(this.selected.id)) {
      this.query = url.query;
      if (!this.#hits?.has(this.selected.id)) this.query = '';
    }
    this.writeUrl();
    if (this.selected && this.selected !== before) this.show(this.selected);
  }
  #params() {
    const plain = noMarks(), marked = Object.keys(plain).some(k => this.marks[k as keyof typeof plain] !== plain[k as keyof typeof plain]);
    return toParams({
      filters: this.filters, query: this.query, id: this.selected?.id ?? null,
      base: this.base === 'field' ? undefined : this.base, marks: marked ? { ...this.marks } : undefined,
    }, this.index?.species ?? []);
  }
  writeUrl(push = false) {
    if (!this.index) return;
    const next = this.#params();
    if (next === location.search) return;
    history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + next + location.hash);
  }
  /* camera false leaves out the # part, which holds where the map is */
  shareUrl(camera: boolean) { return location.origin + location.pathname + (this.index ? this.#params() : location.search) + (camera ? location.hash : ''); }
  notify(msg: string) { this.toast = msg; this.toastId++; }
  find(id: string | null): Water | null { return (id && this.#byId.get(id)) || null; }
  /* true if the name and county alone do not say which water this is */
  ambiguous(w: Water) { return this.#twins.has(w.name + '|' + w.cty.join()); }
  open(w: Water | null, from: From = 'map') {
    if (!w) return;
    this.selected = w;
    this.openedFrom = from;
    this.point = null;
    if (this.mobile) this.panelOpen = false;
    this.filtersOpen = false;
    this.snap = 'half'; this.tab = 0;
    this.list = isLake(w) ? 'lakes' : 'rivers';
    this.writeUrl(true);
    this.show(w);
  }
  close(push = true) {
    this.#deselect(push);
    /* back to the list it came from */
    if (this.mobile && this.openedFrom === 'list') { this.section = 'explore'; this.panelOpen = true; }
  }
  #deselect(push = true) { this.selected = null; this.point = null; this.writeUrl(push); }
  showPoint(p: Point) { this.point = p; this.snap = 'peek'; this.goTo(p.ll); }
  show(w: Water) {
    if (this.point && w === this.selected) return; /* the sheet was resized around a point: stay on it */
    this.target = { box: w.box ?? this.#at(w.ll), maxZoom: isLake(w) ? 14 : 13 };
  }
  goTo(ll: LngLat, maxZoom = 15) { this.target = { box: this.#at(ll), maxZoom }; }
  #at = ([x, y]: LngLat): Box => [x, y, x, y];
  setCounty(c: string) {
    this.filters.county = c;
    if (this.selected && c && !this.selected.cty.includes(c)) this.#deselect(false);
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
    this.#link = {}; this.point = null; this.located = null; this.listScroll = 0; this.resets++;
    if (this.selected) this.#deselect();
    this.target = null; this.target = 'start'; /* asked anew even if the last request was the same */
  }
  go(section: Section) {
    this.filtersOpen = false;
    if (this.mobile && this.selected) this.#deselect();
    this.panelOpen = !(this.panelOpen && this.section === section);
    this.section = section;
  }
  /* switch on a filter that only lakes, or only rivers, can pass: the other kind's own filters would leave nothing */
  only(kind: 'lakes' | 'rivers', change: Partial<Filters>) {
    const f = this.filters;
    if (Object.values(change).some(Boolean)) {
      Object.assign(f, ONLY_OTHER[kind]);
      const hidden = kind === 'lakes' ? CATS.every(k => f.off.includes(k)) : f.off.includes('rivers');
      if (hidden) this.setKind('');
      this.list = kind;
    }
    Object.assign(f, change);
  }
  /* '' for all waters, 'some' with some layers hidden, 'off' with all of them */
  get kind(): '' | 'lakes' | 'rivers' | 'some' | 'off' {
    const off = this.filters.off, lakes = CATS.filter(k => off.includes(k)).length, rivers = off.includes('rivers');
    if (!off.length) return '';
    if (lakes === CATS.length) return rivers ? 'off' : 'rivers';
    return rivers && !lakes ? 'lakes' : 'some';
  }
  setKind(k: AppState['kind']) {
    if (k === 'some' || k === 'off') return;
    this.filters.off = k === 'lakes' ? ['rivers'] : k === 'rivers' ? [...CATS] : [];
    if (k) { Object.assign(this.filters, ONLY_OTHER[k]); this.list = k; }
  }
  setOff(k: Kind, show: boolean) { const off = this.filters.off; this.filters.off = show ? off.filter(x => x !== k) : [...off, k]; }

  /* every active filter with the way to remove it */
  active = $derived.by(() => {
    const f = this.filters, out: { label: string; off: () => void }[] = [];
    const add = (on: unknown, label: string, off: () => void) => { if (on) out.push({ label, off }); };
    f.species.forEach(i => { const n = this.index?.species[i] ?? ''; add(true, PROTECTED_SPECIES.includes(n) ? n + ' (protected)' : n, () => this.toggleSpecies(i)); });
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
