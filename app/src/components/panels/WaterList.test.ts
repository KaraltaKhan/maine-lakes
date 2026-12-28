// @vitest-environment jsdom
import '../../test/dom';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Lake } from '../../lib/data';
import WaterList from './WaterList.svelte';

const items: Lake[] = Array.from({ length: 100 }, (_, i) => ({ id: String(i + 1), name: 'Pond ' + i, cty: ['Oxford'], ll: [-70, 45], cat: 'cold', sp: [], pr: [] }));
let view: object, box: HTMLElement;
/* jsdom does no layout: give the list a 400px window that can scroll */
beforeAll(() => { Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 400 }); });
afterAll(() => { delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight; });
beforeEach(() => {
  view = mount(WaterList, { target: document.body, props: { items, label: 'Lakes' } });
  flushSync();
  box = document.querySelector<HTMLElement>('#list')!;
  Object.defineProperty(box, 'scrollTop', { value: 0, writable: true });
});
afterEach(() => { unmount(view); document.body.innerHTML = ''; });

const stops = () => [...box.querySelectorAll<HTMLElement>('button[tabindex="0"]')].map(b => b.dataset.i);
const focused = () => (document.activeElement as HTMLElement).dataset.i;
async function press(key: string) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  (box.contains(document.activeElement) ? document.activeElement! : box.querySelector('button')!).dispatchEvent(e);
  await tick(); await tick();
  return e;
}

describe('WaterList keyboard', () => {
  it('is a single Tab stop', () => {
    expect(box.querySelectorAll('button').length).toBeGreaterThan(1);
    expect(stops()).toEqual(['0']);
  });
  it('moves focus and the Tab stop with the arrows, stopping at the top', async () => {
    expect((await press('ArrowDown')).defaultPrevented).toBe(true);
    await press('ArrowDown');
    expect(focused()).toBe('2'); expect(stops()).toEqual(['2']);
    await press('ArrowUp'); await press('ArrowUp'); await press('ArrowUp');
    expect(focused()).toBe('0'); expect(stops()).toEqual(['0']);
  });
  it('reaches rows that were not drawn with End, and comes back with Home', async () => {
    expect(box.querySelector('[data-i="99"]')).toBeNull();
    await press('End');
    expect(focused()).toBe('99'); expect(stops()).toEqual(['99']);
    await press('Home');
    expect(focused()).toBe('0'); expect(stops()).toEqual(['0']);
  });
  it('still has one Tab stop after scrolling the current row out of view', () => {
    box.scrollTop = 3000;
    box.dispatchEvent(new Event('scroll'));
    flushSync();
    expect(box.querySelector('[data-i="0"]')).toBeNull();
    expect(stops()).toHaveLength(1);
  });
});
