// @vitest-environment jsdom
import '../test/dom';
/* effects run on the next turn; flushSync would be another copy of Svelte after resetModules */
const settle = () => new Promise(r => setTimeout(r));
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Index, Lake } from './data';

let give: (i: Index) => void;
vi.mock('./data', async real => ({
  ...await real<typeof import('./data')>(),
  loadGlyphs: async () => ({}),
  loadIndex: () => new Promise<Index>(ok => { give = ok; }),
}));
const lake = { id: '390', name: 'Moosehead Lake', cty: ['Piscataquis'], sp: [], ll: [-69.7, 45.8], cat: 'cold', depth: 246, acres: 75000 } as unknown as Lake;
const index = { release: 'a', lakes: [lake], rivers: [], species: [], codes: {}, countyBox: {} } as unknown as Index;

beforeEach(() => { vi.resetModules(); history.replaceState(null, '', '/'); localStorage.clear(); });
const start = async (search = '/') => {
  history.replaceState(null, '', search);
  const { app } = await import('./app.svelte');
  const loading = app.load(); give(index); await loading;
  return app;
};
const PREFS = 'maineLakes.v2.prefs';

describe('app state', () => {
  it('keeps a search and filters entered while the data loads', async () => {
    const { app } = await import('./app.svelte');
    const loading = app.load();
    app.query = 'moosehead'; app.filters.launch = true;
    give(index); await loading;
    expect(app.query).toBe('moosehead');
    expect(app.filters.launch).toBe(true);
  });
  it('Back closes the water but keeps filters set since', async () => {
    const { app } = await import('./app.svelte');
    const loading = app.load(); give(index); await loading;
    app.open(lake);
    app.filters.launch = true; app.writeUrl();
    history.back();
    await vi.waitFor(() => expect(app.selected).toBeNull());
    expect(app.filters.launch).toBe(true);
    expect(location.search).toBe('?launch=1');
  });
  it('opens a bookmark from the first atlas', async () => {
    const app = await start('/?water=390&q=Moosehead+Lake&l_base=Dark&l_warm=0&l_launch=1&map=1259.09%2C1638.76%2C1.404');
    expect(app.selected?.id).toBe('390');
    expect(app.base).toBe('dark');
    expect(app.marks).toMatchObject({ labels: true, sites: true });
    expect(app.filters.off).toEqual(['warm']);
    app.writeUrl();
    expect(location.search).toContain('lake=0390');
    expect(location.search).toContain('base=dark');
  });
  it('does not save what only the address asked for, and keeps saved layers for a water link', async () => {
    const { setConsent, savePrefs } = await import('./prefs.svelte');
    savePrefs({ base: 'street', marks: { labels: true, sites: false, sections: false, dams: false }, off: ['warm'] });
    setConsent(true);
    vi.resetModules();
    const app = await start('/?lake=0390&base=dark');
    await settle();
    expect(app.base).toBe('dark');
    expect(app.filters.off).toEqual(['warm']);
    expect(JSON.parse(localStorage.getItem(PREFS)!)).toMatchObject({ base: 'street', off: ['warm'] });
  });
  it('stops saving once consent is withdrawn in another tab', async () => {
    const { setConsent, privacy, clearStored } = await import('./prefs.svelte');
    const app = await start();
    setConsent(true); await settle();
    app.base = 'topo'; await settle();
    expect(localStorage.getItem(PREFS)).toContain('topo');
    localStorage.removeItem('maineLakes.consent'); localStorage.removeItem(PREFS); /* the other tab */
    app.base = 'dark'; await settle();
    expect(localStorage.getItem(PREFS)).toBeNull();
    dispatchEvent(new StorageEvent('storage', { key: 'maineLakes.consent' }));
    expect(privacy.consent).toBeNull();
    expect(clearStored()).toBe(true);
  });
  it('returns to the list on a phone, and recentres on every Reset', async () => {
    const app = await start();
    app.mobile = true;
    app.open(lake, 'list');
    app.showPoint({ ll: [-69.7, 45.8], title: 'Launch', kind: 'site', owner: '390' });
    app.close();
    expect(app.point).toBeNull();
    expect(app.panelOpen).toBe(true);
    app.reset(); app.reset();
    expect(app.resets).toBe(2);
    expect(app.target).toBe('start');
  });
});
