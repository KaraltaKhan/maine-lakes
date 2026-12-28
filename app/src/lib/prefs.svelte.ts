/* The one optional thing kept in the browser: the map style and visible layers, and only with permission. */
import type { BaseId } from './app.svelte';
import type { Kind } from './filters';

export interface Prefs { base: BaseId; marks: { labels: boolean; sites: boolean; sections: boolean; dams: boolean }; off: Kind[]; slash?: boolean }
interface Consent { prefs: boolean; at: number; version: string }
const CONSENT_KEY = 'maineLakes.consent', PREFS_KEY = 'maineLakes.v2.prefs', OLD_KEY = 'maineLakes.prefs', DAYS = 182;
const VERSION = '2026-12-27'; /* change it to ask everyone again */
const BASES: BaseId[] = ['field', 'topo', 'street', 'satellite', 'dark'];
const KINDS: Kind[] = ['cold', 'warm', 'mixed', 'none', 'rivers'];
export const gpc = (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

function read<T>(key: string): T | null { try { return JSON.parse(localStorage.getItem(key)!) as T; } catch { return null; } }
/* true only if the browser took it */
function write(key: string, value: unknown) { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; /* storage is blocked */ } }
const valid = (c: Consent | null) => !!c && c.version === VERSION && typeof c.prefs === 'boolean' && Date.now() - c.at < DAYS * 864e5;

function start(): Consent | null {
  write(OLD_KEY, null); /* left by the first atlas */
  const c = read<Consent>(CONSENT_KEY), ok = valid(c);
  if (c && !ok) write(CONSENT_KEY, null);
  if (!ok || !c!.prefs) write(PREFS_KEY, null);
  return ok ? c : null;
}
class Privacy { consent = $state.raw<Consent | null>(start()); }
export const privacy = new Privacy();
/* a choice made or withdrawn in another tab counts here too */
addEventListener('storage', e => {
  if (e.key !== CONSENT_KEY && e.key !== null) return;
  const c = read<Consent>(CONSENT_KEY);
  privacy.consent = valid(c) ? c : null;
});

let latest: Prefs | null = null;
/* the stored choice is read again each time: another tab may have withdrawn it */
export function savePrefs(p: Prefs) {
  latest = p;
  const c = read<Consent>(CONSENT_KEY);
  if (valid(c) && c!.prefs) write(PREFS_KEY, p);
}
export function loadPrefs(): Prefs | null {
  const p = privacy.consent?.prefs ? read<Partial<Prefs>>(PREFS_KEY) : null;
  if (!p) return null;
  const marks = Object.fromEntries(Object.entries(p.marks ?? {}).filter(([k, v]) => ['labels', 'sites', 'sections', 'dams'].includes(k) && typeof v === 'boolean'));
  return { base: BASES.find(b => b === p.base) ?? 'field', marks: marks as unknown as Prefs['marks'], off: KINDS.filter(k => Array.isArray(p.off) && p.off.includes(k)), slash: p.slash !== false };
}
export function setConsent(prefs: boolean) {
  privacy.consent = { prefs, at: Date.now(), version: VERSION };
  const saved = write(CONSENT_KEY, privacy.consent), kept = write(PREFS_KEY, prefs ? latest : null), old = write(OLD_KEY, null);
  return saved && kept && old;
}
export function clearStored() {
  privacy.consent = null;
  return [CONSENT_KEY, PREFS_KEY, OLD_KEY].map(k => write(k, null)).every(Boolean);
}
export const stored = () => ({ exported: new Date().toISOString(), choice: read(CONSENT_KEY), preferences: read(PREFS_KEY) });
