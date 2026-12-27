import { describe, expect, it, vi } from 'vitest';
import { fmtDate, type Index, type Lake, type River } from './data';
import { noFilters, select, type Filters } from './filters';
import { buildSearch } from './search';
import { loadBase, viewFilters } from './style';
import { fromParams, toParams } from './url';

const species = ['Brook trout', 'Lake trout', 'Smallmouth bass'];
const lake = (id: string, name: string, x: Partial<Lake> = {}): Lake => ({ id, name, cty: ['Oxford'], ll: [-70, 45], cat: 'cold', sp: [], pr: [], ...x });
const river = (id: string, name: string, x: Partial<River> = {}): River => ({ id, name, cty: ['Oxford'], ll: [-70, 45], sp: [], ...x });
const lakes = [
  lake('390', 'Moosehead Lake', { cty: ['Piscataquis'], size: 75472, depth: 240, sp: [0, 1], pr: [1], launch: 1, stocked: 2026 }),
  lake('12', 'Long Pond', { size: 10, sp: [2], cat: 'warm' }), lake('13', 'Long Pond', { size: 900, sp: [0] }),
];
const rivers = [
  river('MS1', 'Kennebec River', { tier: 1, sp: [0], stocked: 2023, dam: 1 }),
  river('MS2', 'Chemquasabamticook Stream'), river('MS3', 'Marsh Stream', { dam: 1 }),
];
const search = buildSearch({ species, lakes, rivers, codes: {}, countyBox: {} } as Index);
const run = (f: Partial<Filters> = {}, q = '') => {
  const m = select(lakes, rivers, { ...noFilters(), ...f }, search(q));
  return [m.lakes.map(l => l.id), m.rivers.map(r => r.id)];
};

describe('filters', () => {
  it('hides rivers without fishing information by default', () => {
    expect(run()).toEqual([['390', '12', '13'], ['MS1']]);
    expect(run({ allRivers: true })[1]).toHaveLength(3);
  });
  it('keeps lake-only and river-only filters from leaving the other kind behind', () => {
    expect(run({ minDepth: 100 })).toEqual([['390'], []]);
    expect(run({ dam: true })).toEqual([[], ['MS1', 'MS3']]);
  });
  it('applies stocking to both kinds', () => expect(run({ stocked: 2022 })).toEqual([['390'], ['MS1']]));
  it('matches any or all fish, or only principal ones', () => {
    expect(run({ species: [0, 1] })[0]).toEqual(['390', '13']);
    expect(run({ species: [0, 1], all: true })[0]).toEqual(['390']);
    expect(run({ species: [0], principal: true })).toEqual([[], []]);
  });
  it('treats Eradicated lakes as passing the no-invasive-plants filter', () => {
    const sample = [
      lake('1', 'Clean', { inv: 'Not infested' }),
      lake('2', 'Cleared', { inv: 'Eradicated' }),
      lake('3', 'Infested', { inv: 'Infested' }),
      lake('4', 'Unknown'),
    ];
    expect(select(sample, [], { ...noFilters(), clean: true }, null).lakes.map(l => l.id)).toEqual(['1', '2']);
  });
});
describe('search', () => {
  it('finds rivers that are hidden by default', () => expect(run({}, 'chemquasabamticook')).toEqual([[], ['MS2']]));
  it('forgives misspelling', () => expect(run({}, 'chemquasabmticook')[1]).toEqual(['MS2']));
  it('finds a lake by MIDAS number, with or without the zero', () => {
    expect(run({}, '0390')[0]).toEqual(['390']); expect(run({}, '390')[0]).toEqual(['390']);
  });
  it('ignores the words County and MIDAS', () => {
    expect(run({}, 'Piscataquis County')[0]).toEqual(['390']); expect(run({}, 'MIDAS 0390')[0]).toEqual(['390']);
  });
  it('takes an ID to mean that water only', () => {
    const waters = [lake('2', 'Indian Pond'), lake('2676', 'Tobey Pond 2'), lake('390', 'Moosehead Lake')];
    const find = buildSearch({ species, lakes: waters, rivers: [river('MS0016', 'East Branch')], codes: {}, countyBox: {} } as unknown as Index);
    const ids = (q: string) => [...find(q)!].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    expect(ids('MIDAS 2')).toEqual(['2']);
    expect(ids('2')).toEqual(['2', '2676']);
    expect(ids('ms0016')).toEqual(['MS0016']);
    for (const q of ['0391', 'MIDAS 391', 'MS0000']) expect(ids(q)).toEqual([]);
  });
  it('keeps a named county to that county', () => {
    expect(run({}, 'long pond Oxford County')[0]).toEqual(['13', '12']);
    expect(run({}, 'long pond York County')).toEqual([[], []]);
  });
  it('answers a species name from the fish recorded, not from words in names', () => {
    const find = buildSearch({ species, lakes, rivers: [river('MS9', 'Trout Brook')], codes: {}, countyBox: {} } as unknown as Index);
    expect([...find('brook trout')!.keys()].sort()).toEqual(['13', '390']);
    expect(find('bass')!.has('12')).toBe(true);
  });
  it('knows local fish names', () => expect(run({}, 'togue')[0]).toEqual(['390']));
  it('puts the bigger of two same-named waters first', () => expect(run({}, 'long pond')[0]).toEqual(['13', '12']));
});
describe('address', () => {
  it('survives a round trip', () => {
    const s = { filters: { ...noFilters(), species: [1, 2], county: 'York', stocked: 2022, launch: true, off: ['warm' as const] }, query: 'long pond', id: '390' };
    expect(fromParams(toParams(s, species), species)).toEqual(s);
  });
  it('leaves out flags that change nothing', () => {
    expect(toParams({ filters: { ...noFilters(), all: true, principal: true }, query: '', id: null }, species)).toBe('');
    expect(fromParams('?lake=0000&minAcres=250&principal=1', species)).toEqual({ filters: noFilters(), query: '', id: null });
  });
  it('reads links from the first atlas', () => {
    const s = fromParams('?water=390&fish=Brook+trout%7CLake+trout&county=Oxford&list=river&l_base=Dark&l_dam=1', species);
    expect(s).toMatchObject({ id: '390', base: 'dark', list: 'rivers', marks: { labels: true, dams: true } });
    expect(s.filters).toMatchObject({ species: [0, 1], county: 'Oxford' });
    expect(fromParams('?water=r0', species).id).toBeNull();
  });
  it('ignores nonsense', () => expect(fromParams('?species=shark&county=mars&stocked=x&off=zzz', species)).toEqual({ filters: noFilters(), query: '', id: null }));
});
describe('style & helpers', () => {
  it('omits selected id from list filters when already matched', () => {
    const f = viewFilters({
      lakes: ['390', '13'], rivers: 'tier', few: false, county: '',
      selected: '390', selectedInLakes: true, selectedInRivers: false,
      marks: { labels: true, sites: true, sections: true, dams: true },
    });
    expect(f['atlas-lake-fill']).toEqual(['match', ['get', 'id'], ['390', '13'], true, false]);
    expect(JSON.stringify(f['atlas-dot'])).not.toContain('["==",["get","id"],"390"]');
    expect(JSON.stringify(f['atlas-label'])).not.toContain('["==",["get","id"],"390"]');
    /* its own launches show at any zoom, unless launches are switched off */
    expect(f['atlas-sites']).toEqual(['all', true, ['any', ['==', ['get', 'owner'], '390'], expect.anything()]]);
  });
  it('keeps fallback blank style free of remote glyphs URL', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const orig = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    try {
      const res = await loadBase('field');
      expect(res.ok).toBe(false);
      expect(res.style.glyphs).toBeUndefined();
    } finally {
      globalThis.fetch = orig;
      warn.mockRestore();
    }
  });
  it('formats ISO stocking dates cleanly', () => {
    expect(fmtDate('2026-12-10')).toBe('Dec 10, 2026');
    expect(fmtDate('bad')).toBe('bad');
    expect(fmtDate(undefined)).toBeNull();
  });
});
