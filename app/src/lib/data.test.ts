import { describe, expect, it, vi } from 'vitest';
import { closureOf, fmtAcres, idLabel, lawPageUrl, LAWBOOK_URL, loadDetail, loadIndex, releaseChanged, rulesOutdated, type Lake, type River } from './data';

describe('rulesOutdated', () => {
  it('turns at midnight on New Year in Maine, not in UTC', () => {
    expect(rulesOutdated(new Date('2027-01-01T00:00:00Z'))).toBe(false);
    expect(rulesOutdated(new Date('2027-01-01T04:59:59Z'))).toBe(false);
    expect(rulesOutdated(new Date('2027-01-01T05:00:00Z'))).toBe(true);
  });
});
describe('fmtAcres', () => {
  it('never shows a small water as 0.0', () => {
    expect([0.001, 0.049, 0.05, 0].map(fmtAcres)).toEqual(['<0.1', '<0.1', '0.1', '0.0']);
  });
  it('drops the decimal once the number would read as 10', () => {
    expect([9.94, 9.95, 75471.6].map(fmtAcres)).toEqual(['9.9', '10', '75,472']);
  });
});
describe('closureOf', () => {
  const w = (closed?: Lake['closed']) => ({ id: '1', cat: 'cold', closed }) as Lake;
  const in2026 = new Date('2026-06-01T12:00:00Z'), in2027 = new Date('2027-06-01T12:00:00Z');
  it('is whole for all year, and for the shut year of an odd or even water', () => {
    expect(closureOf(w(), in2026)).toBeNull();
    expect(closureOf(w('all'), in2026)).toMatchObject({ whole: true, title: 'Closed to all fishing' });
    expect(closureOf(w('odd'), in2026)).toMatchObject({ whole: true, title: 'Closed to all fishing in 2026' });
    expect(closureOf(w('odd'), in2027)).toMatchObject({ whole: false, title: 'Closed in even-numbered years' });
    expect(closureOf(w('even'), in2026)).toMatchObject({ whole: false, title: 'Closed in odd-numbered years' });
    expect(closureOf(w('some'), in2026)).toMatchObject({ whole: false, title: 'Closed at some times or places' });
  });
});
describe('labels', () => {
  it('names a water by its number and size', () => {
    expect(idLabel({ id: '541', cat: 'warm', size: 3.5 } as Lake)).toBe('MIDAS 0541 · 3.5 ac');
    expect(idLabel({ id: 'MS0016', size: 47.7 } as River)).toBe('MS0016 · 47.7 mi');
    expect(lawPageUrl(44)).toBe(LAWBOOK_URL + '#page=44');
    expect(lawPageUrl()).toBe(LAWBOOK_URL);
  });
});
describe('loading', () => {
  const json = (body: unknown) => new Response(JSON.stringify(body));
  it('rejects a bad record, fetches it again and fills missing lists', async () => {
    vi.stubGlobal('document', { baseURI: 'http://localhost/' });
    const replies: unknown[] = [{ release: 'a' }, {}, { '4370': {} }, { '4370': { regs: 'x', species: [] } }, { release: 'a' }, { release: 'b' }];
    const fetched = vi.fn(async (_url: string, _init?: RequestInit) => json(replies.shift()));
    vi.stubGlobal('fetch', fetched);
    const lake = { id: '4370', cat: 'cold' } as Lake;
    await loadIndex();
    await expect(loadDetail(lake)).rejects.toThrow();
    await expect(loadDetail(lake)).rejects.toThrow();
    expect(await loadDetail(lake)).toMatchObject({ regs: 'x', sites: [], regCodes: [] });
    expect(fetched.mock.calls[3][0]).toBe('http://localhost/data/detail/lake-24.json?v=a');
    expect(fetched.mock.calls[3][1]).toEqual({ cache: 'reload', signal: expect.any(AbortSignal) });
    expect(await releaseChanged()).toBe(false);
    expect(await releaseChanged()).toBe(true);
    fetched.mockRejectedValueOnce(new Error('offline'));
    expect(await releaseChanged()).toBe(false);
    vi.unstubAllGlobals();
  });
});
