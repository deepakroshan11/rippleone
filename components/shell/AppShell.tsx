'use client';

import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FolderOpen, LayoutGrid, Plus } from 'lucide-react';

const RECENT_KEY = 'rippleone_recent_prompts';

function readRaw(): string | null {
  try { return localStorage.getItem(RECENT_KEY); } catch { return null; }
}
function parseRecent(raw: string | null): string[] {
  try {
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}
function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener('rippleone:recent', onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener('rippleone:recent', onChange);
  };
}

/** Save a prompt to "Recent" and open the editor, which generates it immediately. */
export function useStartPrompt() {
  const router = useRouter();
  return (text: string) => {
    const value = text.trim();
    if (!value) return;
    try {
      const next = [value, ...parseRecent(readRaw()).filter(r => r !== value)].slice(0, 8);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('rippleone:recent'));
    } catch { /* storage unavailable: recents are a convenience only */ }
    router.push(`/editor/new?prompt=${encodeURIComponent(value)}`);
  };
}

const NAV = [
  { href: '/', label: 'New splash', icon: Plus },
  { href: '/templates', label: 'Templates', icon: LayoutGrid },
  { href: '/dashboard', label: 'Projects', icon: FolderOpen },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const start = useStartPrompt();
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const recent = useMemo(() => parseRecent(raw), [raw]);

  return (
    <div className="shell">
      <aside className="shell-side">
        <Link href="/" className="shell-brand">
          <span className="shell-mark" aria-hidden />
          RippleOne
        </Link>
        <nav className="shell-nav">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`shell-item${pathname === href ? ' is-active' : ''}`}>
              <Icon size={15} strokeWidth={2} /> {label}
            </Link>
          ))}
        </nav>
        <div className="shell-label">Recent</div>
        {recent.length === 0
          ? <div className="shell-empty">No splashes yet</div>
          : recent.map(r => (
              <button key={r} className="shell-recent" onClick={() => start(r)} title={r}>{r}</button>
            ))}
        <div className="shell-legal"><Link href="/privacy">Privacy</Link><span aria-hidden>·</span><Link href="/terms">Terms</Link></div>
      </aside>
      <main className="shell-main">
        {children}
        <footer className="shell-foot">
          <span>© {new Date().getFullYear()} RippleOne</span>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </footer>
      </main>
      {/* Phones: the sidebar is hidden, so the same links sit in a bottom bar. */}
      <nav className="shell-mnav" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={pathname === href ? 'is-active' : ''}>
            <Icon size={20} strokeWidth={2} /> {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
