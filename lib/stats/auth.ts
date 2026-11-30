import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Access to the private insights page (server only).
 * The page lives at /insights/<ADMIN_PATH> and needs ADMIN_PASSWORD. Both are environment variables,
 * so neither appears in the code. A signed cookie keeps the owner logged in for 30 days;
 * changing the password logs every device out.
 */

export const ADMIN_COOKIE = 'ro_insights';
export const ADMIN_COOKIE_PATH = '/insights';
export const SESSION_DAYS = 30;

export function adminConfig(): { path: string | null; password: string | null } {
  const path = process.env.ADMIN_PATH?.trim() ?? '';
  const password = process.env.ADMIN_PASSWORD?.trim() ?? '';
  return {
    path: /^[A-Za-z0-9_-]{8,64}$/.test(path) ? path : null,
    password: password.length >= 10 ? password : null,
  };
}

/** Constant-time comparison of two strings of any length. */
export function sameSecret(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

const sign = (password: string, expires: number) =>
  createHmac('sha256', password).update(`ripple-insights:${expires}`).digest('base64url');

export function sessionToken(password: string, now = Date.now()): string {
  const expires = now + SESSION_DAYS * 86_400_000;
  return `${expires}.${sign(password, expires)}`;
}

export function sessionValid(token: string | undefined, password: string, now = Date.now()): boolean {
  if (!token) return false;
  const [expires, mac] = token.split('.');
  const exp = Number(expires);
  if (!Number.isFinite(exp) || exp < now || !mac) return false;
  return sameSecret(mac, sign(password, exp));
}

// ---------- password guessing guard ----------
// Per address, in memory: 5 wrong passwords lock that address out for 15 minutes on that server instance.
// With a long random password this is a second layer, not the main protection.

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;
const fails = new Map<string, number[]>();

export function loginBlocked(ip: string, now = Date.now()): boolean {
  const recent = (fails.get(ip) ?? []).filter(t => now - t < WINDOW_MS);
  fails.set(ip, recent);
  return recent.length >= MAX_FAILS;
}

export function noteFailedLogin(ip: string, now = Date.now()): void {
  fails.set(ip, [...(fails.get(ip) ?? []).filter(t => now - t < WINDOW_MS), now]);
  if (fails.size > 2000) for (const [k, v] of fails) if (!v.length || now - v[v.length - 1] > WINDOW_MS) fails.delete(k);
}

export function clearFailedLogins(ip: string): void {
  fails.delete(ip);
}
