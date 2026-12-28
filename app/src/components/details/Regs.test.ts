// @vitest-environment jsdom
import '../../test/dom';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../lib/app.svelte';
import Regs from './Regs.svelte';

let view: object | undefined;
const show = (props: { codes: string[]; text: string; page?: number; see?: { name: string; id?: string }[] }) => {
  if (view) unmount(view);
  document.body.innerHTML = '';
  view = mount(Regs, { target: document.body, props });
  return document.body.textContent!;
};
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-27T12:00:00Z')); });
afterEach(() => { if (view) unmount(view); view = undefined; vi.useRealTimers(); });

describe('Regs', () => {
  it('warns that the rules are outdated only once their year is over', () => {
    expect(show({ codes: ['S-1'], text: '' })).not.toContain('may have changed. Check');
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
    expect(show({ codes: ['S-1'], text: '' })).toContain('These are the 2026 rules and they may have changed.');
  });
  it('does not let a water with no rules read as unrestricted', () => {
    const text = show({ codes: [], text: '' });
    expect(text).toContain('general fishing law still applies');
    expect(text).toContain('does not mean it is open or unrestricted');
  });
  it('keeps the outdated warning on a water with no rules', () => {
    vi.setSystemTime(new Date('2027-06-01T12:00:00Z'));
    expect(show({ codes: [], text: '' })).toContain('may have changed');
  });
  it('offers the water or the page a See reference points to', () => {
    app.index = { release: '', species: [], codes: {}, countyBox: {}, rivers: [], lakes: [{ id: '9', name: 'Big Pond', cty: ['York'], ll: [-70, 44], cat: 'cold', sp: [], pr: [] }] };
    const open = vi.spyOn(app, 'open').mockImplementation(() => {});
    const text = show({ codes: [], text: 'See Big Pond.', page: 38, see: [{ name: 'Big Pond', id: '9' }, { name: 'Little Brook' }] });
    expect(text).toContain('page 38 of the PDF');
    expect(text).toContain('See also: Little Brook');
    expect([...document.querySelectorAll('a')].some(a => a.href.endsWith('#page=38'))).toBe(true);
    document.querySelector<HTMLButtonElement>('button')!.click();
    expect(open).toHaveBeenCalledWith(app.find('9'));
    open.mockRestore(); app.index = null;
  });
  it('adds the outdated warning to an open panel at midnight in Maine', () => {
    vi.useRealTimers(); vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-01T04:59:58Z'));
    show({ codes: [], text: '' }); flushSync();
    expect(document.body.textContent).not.toContain('may have changed. Check');
    vi.advanceTimersByTime(3000); flushSync();
    expect(document.body.textContent).toContain('These are the 2026 rules');
  });
});
