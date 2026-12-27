/* What jsdom lacks. Import this first: lib/app.svelte.ts calls matchMedia as soon as it is loaded. */
globalThis.matchMedia = (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollTo = () => {};
Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } });
