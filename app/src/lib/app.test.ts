// @vitest-environment jsdom
import '../test/dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Index, Lake } from './data';

let give: (i: Index) => void;
vi.mock('./data', async real => ({
  ...await real<typeof import('./data')>(),
  loadGlyphs: async () => ({}),
  loadIndex: () => new Promise<Index>(ok => { give = ok; }),
}));
const lake = { id: '390', name: 'Moosehead Lake', cty: ['Piscataquis'], sp: [], ll: [-69.7, 45.8], cat: 'cold', depth: 246, acres: 75000 } as unknown as Lake;
const index = { lakes: [lake], rivers: [], species: [], codes: {}, countyBox: {} } as unknown as Index;

beforeEach(() => { vi.resetModules(); history.replaceState(null, '', '/'); });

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
});
