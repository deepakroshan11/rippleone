import { sourceOf, type StatEvent } from './shared';

/**
 * Browser side of the anonymous usage statistics.
 * - Sends only the event name, the page path (no query string) and small labels.
 * - Skipped entirely when the visitor opted out on the Privacy page, the browser sends
 *   Global Privacy Control or Do Not Track, or the page is driven by automation (tests, bots).
 */

const VISITOR_KEY = 'ro-vid';
const VISIT_KEY = 'ro-sid';
const OPT_OUT_KEY = 'ro-stats-off';

function randomId(length = 12): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => (b % 36).toString(36)).join('');
}

/** True when the browser itself asks not to be tracked. */
export function browserOptedOut(): boolean {
  if (typeof navigator === 'undefined') return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1' || nav.webdriver === true;
}

export function statsTurnedOff(): boolean {
  try { return localStorage.getItem(OPT_OUT_KEY) === '1'; } catch { return false; }
}

export function setStatsTurnedOff(off: boolean): void {
  try {
    if (off) localStorage.setItem(OPT_OUT_KEY, '1');
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch { /* storage blocked: nothing is sent anyway */ }
}

function ids(): { v: string; s: string; isNew: boolean } | null {
  try {
    let v = localStorage.getItem(VISITOR_KEY);
    if (!v || !/^[a-z0-9]{8,24}$/.test(v)) { v = randomId(); localStorage.setItem(VISITOR_KEY, v); }
    let s = sessionStorage.getItem(VISIT_KEY);
    const isNew = !s || !/^[a-z0-9]{8,24}$/.test(s);
    if (isNew) { s = randomId(10); sessionStorage.setItem(VISIT_KEY, s); }
    return { v, s: s!, isNew };
  } catch {
    return null; // storage blocked (private mode, strict settings): don't count
  }
}

/** Page path without query or hash, reduced to characters the server accepts. */
function cleanPath(path: string): string {
  const p = path.split(/[?#]/)[0].slice(0, 120);
  return /^\/[\w\-/.]*$/.test(p) ? p : '/other';
}

/** Small labels only (template slugs, layouts, formats). */
type Details = Record<string, string | number>;

export function track(event: StatEvent, details?: Details): void {
  if (typeof window === 'undefined' || browserOptedOut() || statsTurnedOff()) return;
  const path = cleanPath(location.pathname);
  if (path.startsWith('/insights')) return; // the owner's private page is never counted
  const who = ids();
  if (!who) return;
  const body = JSON.stringify({
    v: who.v,
    s: who.s,
    e: event,
    p: path,
    ...(who.isNew ? { n: true, src: sourceOf(document.referrer, new URLSearchParams(location.search).get('utm_source'), location.hostname.replace(/^www\./, '')) } : {}),
    ...(details && Object.keys(details).length ? { d: details } : {}),
  });
  try {
    if (navigator.sendBeacon?.('/api/stats', new Blob([body], { type: 'text/plain' }))) return;
  } catch { /* fall back to fetch */ }
  fetch('/api/stats', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
}
