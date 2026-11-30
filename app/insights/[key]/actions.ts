'use server';

import { cookies, headers } from 'next/headers';
import {
  ADMIN_COOKIE, ADMIN_COOKIE_PATH, SESSION_DAYS, adminConfig, clearFailedLogins, loginBlocked, noteFailedLogin, sameSecret, sessionToken,
} from '@/lib/stats/auth';

export interface LoginState { error?: string }

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: ADMIN_COOKIE_PATH,
  maxAge,
});

async function clientAddress(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || 'local').trim();
}

/** Checks the password for the private insights page and, if right, keeps the owner logged in for 30 days. */
export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const { path, password } = adminConfig();
  if (!path || !password || !sameSecret(String(formData.get('key') ?? ''), path)) return { error: 'This page is not available.' };
  const ip = await clientAddress();
  if (loginBlocked(ip)) return { error: 'Too many wrong passwords. Please wait 15 minutes and try again.' };
  if (!sameSecret(String(formData.get('password') ?? ''), password)) {
    noteFailedLogin(ip);
    await new Promise(resolve => setTimeout(resolve, 600)); // slows down guessing
    return { error: 'That password is not right.' };
  }
  clearFailedLogins(ip);
  // Setting the cookie re-renders the page, which then shows the dashboard.
  (await cookies()).set(ADMIN_COOKIE, sessionToken(password), cookieOptions(SESSION_DAYS * 86_400));
  return {};
}

export async function logout(): Promise<void> {
  (await cookies()).set(ADMIN_COOKIE, '', cookieOptions(0));
}
