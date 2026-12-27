// @vitest-environment jsdom
import '../../test/dom';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../lib/app.svelte';
import type { River, Water } from '../../lib/data';
import Drawer from './Drawer.svelte';

const river = (id: string, cty: string[]): River => ({ id, name: 'Test Stream', cty, ll: [-70, 45], sp: [] });
let view: object | undefined;
const show = (w: Water) => {
  view = mount(Drawer, { target: document.body, props: { w } });
  flushSync();
};
const label = () => document.querySelector('.dname p')!.textContent;
afterEach(async () => {
  if (view) await unmount(view);
  view = undefined; document.body.innerHTML = '';
  app.mobile = false; app.snap = 'half';
  vi.unstubAllGlobals();
});
const pending = () => vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));

describe('Drawer county label', () => {
  it('pluralizes Counties for several Maine counties', () => {
    pending(); show(river('MS1', ['Oxford', 'York']));
    expect(label()).toBe('River or stream · Oxford / York Counties');
  });
  it('does not call a Canadian province a county', () => {
    pending(); show(river('MS1', ['Aroostook', 'Quebec (Canada)']));
    expect(label()).toBe('River or stream · Aroostook County, Quebec (Canada)');
  });
});
describe('Drawer details', () => {
  it('says rules may be missing when loading fails, and Try again fetches anew', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValue({ ok: true, json: async () => ({ MS2: { outline: null } }) });
    vi.stubGlobal('fetch', fetch);
    show(river('MS2', ['Oxford']));
    await vi.waitFor(() => expect(document.body.textContent).toContain('Do not take that to mean there are none.'));
    [...document.querySelectorAll('button')].find(b => b.textContent === 'Try again')!.click();
    await vi.waitFor(() => expect(document.querySelector('.stats')).not.toBeNull());
    expect(document.body.textContent).not.toContain('could not load');
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
describe('Drawer switching waters', () => {
  it('goes from a river to a lake and back without mixing them up', async () => {
    const lake = { id: '7', name: 'Test Pond', cty: ['Oxford'], ll: [-70, 45], cat: 'cold', sp: [], pr: [] } as unknown as Water;
    const detail = { species: [], principal: ['Brook trout'], launches: [], sites: [], regs: '', regCodes: [], acres: 12 };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => String(url).includes('lake-') ? { 7: detail } : { MS4: { outline: null } } })));
    const errors = vi.fn(); addEventListener('error', errors);
    app.selected = river('MS4', ['Oxford']);
    view = mount(Drawer, { target: document.body, props: { get w() { return app.selected!; } } }); flushSync();
    const name = () => document.querySelector('.dname h2')!.textContent;
    await vi.waitFor(() => expect(document.body.textContent).toContain('Water class'));
    app.selected = lake; flushSync();
    expect(name()).toBe('Test Pond');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Surface area'));
    app.selected = river('MS4', ['Oxford']); flushSync();
    expect(name()).toBe('Test Stream');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Water class'));
    expect(document.body.textContent).not.toContain('Surface area');
    expect(errors).not.toHaveBeenCalled();
  });
});
describe('Drawer grip on a phone', () => {
  it('steps through the sheet heights with the arrow keys and stops at both ends', () => {
    pending(); app.mobile = true; show(river('MS3', ['Oxford']));
    const grip = document.querySelector<HTMLElement>('.handle')!;
    const press = (key: string) => { grip.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); flushSync(); return app.snap; };
    expect(['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown'].map(press)).toEqual(['full', 'full', 'half', 'peek', 'peek']);
  });
});
describe('Drawer closures and bad details', () => {
  const lake = (id: string, closed: string) => ({ id, name: 'Test Pond', cty: ['Oxford'], ll: [-70, 45], cat: 'cold', sp: [], pr: [], closed }) as unknown as Water;
  const detail = { species: [], regs: '', acres: 12, max: 20, mean: 8 };
  const serve = (id: string, d: object) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ [id]: d }) })));

  it('keeps a closure above every tab, in the region name and on the collapsed sheet', () => {
    pending(); show(lake('61', 'all'));
    const header = () => document.querySelector('.dh')!.textContent;
    for (const tab of [0, 1, 2, 3]) { app.tab = tab; flushSync(); expect(header()).toContain('Closed to all fishing'); }
    app.snap = 'peek'; flushSync();
    expect(header()).toContain('Closed to all fishing');
    expect(document.querySelector('#drawer')!.getAttribute('aria-label')).toContain('Closed to all fishing');
    expect(document.querySelector('[role=status]')).not.toBeNull();
    app.tab = 0;
  });
  it('shows a partial closure as one line that opens the rules', async () => {
    serve('62', detail); app.tab = 0; show(lake('62', 'some'));
    document.querySelector<HTMLButtonElement>('.dh button.closure')!.click(); flushSync();
    expect(app.tab).toBe(1);
    expect(document.querySelector('.dh .warning')).toBeNull();
    await vi.waitFor(() => expect(document.querySelector('[role=status]')!.textContent).toBe('Test Pond. Closed at some times or places.'));
    app.tab = 0;
  });
  it('treats a malformed record as a failure, and Try again fetches anew', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    serve('63', {}); app.tab = 0; show(lake('63', 'all'));
    await vi.waitFor(() => expect(document.body.textContent).toContain('Do not take that to mean there are none.'));
    expect(document.body.textContent).not.toContain('Loading details…');
    serve('63', detail);
    [...document.querySelectorAll('button')].find(b => b.textContent === 'Try again')!.click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Surface area'));
    vi.restoreAllMocks();
  });
});
