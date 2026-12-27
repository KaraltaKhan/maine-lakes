/* Checks what `npm run data` wrote; skipped where it has not been run.
   Read through Vite rather than node:fs, as the project has no Node types. */
import { describe, expect, it } from 'vitest';
import script from '../../scripts/build-data.mjs?raw';
import type { Index } from './data';

const files = import.meta.glob<string>(['../../public/data/index.json', '../../public/data/sections.geojson', '../../public/data/detail/*.json'], { query: '?raw', import: 'default' });
const read = async <T>(file: string) => JSON.parse(await files['../../public/data/' + file]()) as T;
const noBook = /^const INCLUDE_BOOK = false;/m.test(script);

describe.skipIf(!files['../../public/data/index.json'])('built data', () => {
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
