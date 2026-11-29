import type { RepoSummary } from './repo';

/**
 * The connected repo lives in this browser only (localStorage): its summary always,
 * the access token only if the user ticked "Remember".
 */
const KEY = 'rippleone_repo';
const TOKEN_KEY = 'rippleone_github_token';
const EVENT = 'rippleone:repo';

export type { RepoSummary };

export function getConnection(): RepoSummary | null {
  try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) as RepoSummary : null; } catch { return null; }
}
export function setConnection(s: RepoSummary | null) {
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(EVENT));
}
export function subscribeConnection(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb); };
}
/** Raw string snapshot for useSyncExternalStore. */
export function connectionSnapshot(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function savedToken(): string {
  try { return localStorage.getItem(TOKEN_KEY) ?? ''; } catch { return ''; }
}
export function rememberToken(token: string | null) {
  try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
}

/** One sentence the splash designer understands, built from the repo. */
export function briefFromRepo(s: RepoSummary, extra = ''): string {
  const parts = [`Splash screen for ${s.appName}`];
  if (s.description) parts.push(s.description.replace(/\.$/, ''));
  if (s.colors.length) parts.push(`brand colours ${s.colors.slice(0, 3).join(', ')}`);
  if (extra.trim()) parts.push(extra.trim());
  return parts.join('. ').slice(0, 600);
}

/** What the chat AI is told about the project (no token, no file contents). */
export function contextFromRepo(s: RepoSummary) {
  return {
    name: s.fullName, appName: s.appName, framework: s.framework, description: s.description,
    colors: s.colors, facts: s.facts.slice(0, 10),
  };
}
