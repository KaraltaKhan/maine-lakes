// @vitest-environment jsdom
import '../../test/dom';
import { mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Regs from './Regs.svelte';

let view: object | undefined;
const show = (props: { codes: string[]; text: string }) => {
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
});
