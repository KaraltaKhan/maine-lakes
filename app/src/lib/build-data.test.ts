/* Checks what `npm run data` wrote, so it fails where that has not been run.
   Read through Vite rather than node:fs, as the project has no Node types. */
import { describe, expect, it } from 'vitest';
import script from '../../scripts/build-data.mjs?raw';
import type { Index, LakeDetail, RiverDetail } from './data';

const files = import.meta.glob<string>(['../../public/data/index.json', '../../public/data/release.json', '../../public/data/sections.geojson', '../../public/data/detail/*.json'], { query: '?raw', import: 'default' });
const read = async <T>(file: string) => JSON.parse(await files['../../public/data/' + file]()) as T;
const noBook = /^const INCLUDE_BOOK = false;/m.test(script);

const detail = async (id: string) => {
  const file = id.startsWith('MS') ? `detail/river-${+id.slice(2) % 53}.json` : `detail/lake-${+id % 53}.json`;
  return (await read<Record<string, LakeDetail & RiverDetail>>(file))[id];
};

describe('built data', () => {
  it('names its release', async () => {
    const { release } = await read<Index>('index.json');
    expect(release).toMatch(/^[0-9a-f]{12}$/);
    expect(await read('release.json')).toEqual({ release });
  });
  it('flags closed waters', async () => {
    const { lakes, rivers } = await read<Index>('index.json');
    const closed = new Map([...lakes, ...rivers].map(w => [w.id, w.closed]));
    expect([...closed].filter(([, c]) => c === 'all').map(([id]) => id).sort())
      .toEqual(['4370', '5310', '5598', '4814', '5594', '768', '5590', '5592', '7614', '5588', '5508', '8087', 'MS4254'].sort());
    expect(['9811', '9641', '4874', '3328', 'MS0016', '447'].map(id => closed.get(id))).toEqual(['odd', 'even', 'some', 'some', 'some', undefined]);
  });
  it('keeps the rules that were once missing or misjoined', async () => {
    expect((await detail('8087')).regs).toContain('Closed to all fishing');
    expect(await detail('3328')).toMatchObject({ page: 44, regs: expect.stringContaining('July and August') });
    expect((await detail('2910')).regs).toBe('');
    expect(await detail('5876')).toMatchObject({ page: 20, note: expect.stringContaining('Coffin Ponds') });
    expect((await detail('447')).regs).toContain('LONG POND, LITTLE');
    expect((await detail('4622')).regs).toContain('LONG POND, Mount Desert');
    expect((await detail('MS0016')).regs).toContain('Matagamon Dam');
    expect((await detail('MS0739')).regs).toContain('MILLINOCKET STREAM');
    expect((await detail('9530')).regs).toContain('From October 21 - January 31: Closed to all fishing');
    expect((await detail('2730')).regs).toContain('SOURDNAHUNK LAKE');
    expect((await detail('2730')).see).toBeUndefined();
    expect((await detail('MS4256')).see).toEqual([{ name: 'Sebasticook River, East Branch', id: 'MS0087' }]);
  });

  it('gives every water its own id', async () => {
    const { lakes, rivers } = await read<Index>('index.json');
    const ids = [...lakes, ...rivers].map(w => w.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('writes Canadian areas as "Name (Canada)"', async () => {
    const { lakes, rivers } = await read<Index>('index.json');
    expect([...lakes, ...rivers].flatMap(w => w.cty).filter(c => /-Canada$/.test(c))).toEqual([]);
  });
  it.skipIf(!noBook)('publishes nothing from the printed guide book', async () => {
    expect((await read<{ features: unknown[] }>('sections.geojson')).features).toEqual([]);
    const shards = Object.keys(files).filter(f => f.includes('/detail/'));
    expect(shards.length).toBeGreaterThan(0);
    const records = (await Promise.all(shards.map(async f => Object.entries(JSON.parse(await files[f]()) as Record<string, object>)))).flat();
    const leaked = records.flatMap(([id, d]) => ['notes', 'season', 'book', 'atlas', 'sections'].filter(k => k in d).map(k => `${id}.${k}`));
    expect(leaked).toEqual([]);
  });
});
