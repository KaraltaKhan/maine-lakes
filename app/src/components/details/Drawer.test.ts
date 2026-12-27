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
      .mockResolvedValue({ ok: true, json: async () => ({ MS2: {} }) });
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
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => String(url).includes('lake-') ? { 7: detail } : { MS4: {} } })));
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
