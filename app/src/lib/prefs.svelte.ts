/* The one optional thing kept in the browser: the map style and visible layers, and only with permission. */
import type { BaseId } from './app.svelte';
import type { Kind } from './filters';

export interface Prefs { base: BaseId; marks: { labels: boolean; sites: boolean; sections: boolean; dams: boolean }; off: Kind[] }
interface Consent { prefs: boolean; at: number; version: string }
const CONSENT_KEY = 'maineLakes.consent', PREFS_KEY = 'maineLakes.v2.prefs', DAYS = 182;
const VERSION = '2026-12-27'; /* change it to ask everyone again */
const BASES: BaseId[] = ['field', 'topo', 'street', 'satellite', 'dark'], KINDS: Kind[] = ['cold', 'warm', 'mixed', 'none', 'rivers'];
export const gpc = (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

function read<T>(key: string): T | null { try { return JSON.parse(localStorage.getItem(key)!) as T; } catch { return null; } }
function write(key: string, value: unknown) { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is blocked */ } }

function start(): Consent | null {
  const c = read<Consent>(CONSENT_KEY);
  if (c && c.version === VERSION && typeof c.prefs === 'boolean' && Date.now() - c.at < DAYS * 864e5) return c;
  if (c) { write(CONSENT_KEY, null); write(PREFS_KEY, null); }
  return null;
}
class Privacy { consent = $state.raw<Consent | null>(start()); }
export const privacy = new Privacy();

let latest: Prefs | null = null;
export function savePrefs(p: Prefs) { latest = p; if (privacy.consent?.prefs) write(PREFS_KEY, p); }
export function loadPrefs(): Prefs | null {
  const p = privacy.consent?.prefs ? read<Partial<Prefs>>(PREFS_KEY) : null;
  if (!p) return null;
  const marks = Object.fromEntries(Object.entries(p.marks ?? {}).filter(([k, v]) => ['labels', 'sites', 'sections', 'dams'].includes(k) && typeof v === 'boolean'));
  return { base: BASES.find(b => b === p.base) ?? 'field', marks: marks as unknown as Prefs['marks'], off: KINDS.filter(k => Array.isArray(p.off) && p.off.includes(k)) };
}
export function setConsent(prefs: boolean) {
  privacy.consent = { prefs, at: Date.now(), version: VERSION };
  write(CONSENT_KEY, privacy.consent);
  write(PREFS_KEY, prefs ? latest : null);
}
export function clearStored() { privacy.consent = null; write(CONSENT_KEY, null); write(PREFS_KEY, null); }
export const stored = () => ({ exported: new Date().toISOString(), choice: read(CONSENT_KEY), preferences: read(PREFS_KEY) });
