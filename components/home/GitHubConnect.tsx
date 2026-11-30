'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, Lock, Sparkles, MessageCircle, RefreshCw, Unplug, X } from 'lucide-react';
import {
  connectionSnapshot, rememberToken, savedToken, setConnection, subscribeConnection, type RepoSummary,
} from '@/lib/github/connection';
import type { RepoListItem } from '@/lib/github/repo';
import { track } from '@/lib/stats/client';

/** GitHub's mark, for the "connect GitHub" button (allowed by GitHub's logo guidelines). */
export function GitHubMark({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function Summary({ s }: { s: RepoSummary }) {
  return (
    <div className="gh-sum">
      <div className="gh-sum-top">
        {/* eslint-disable-next-line @next/next/no-img-element -- a data URL from the repo, nothing to optimise */}
        {s.logo ? <img src={s.logo} alt="" className="gh-logo" /> : <span className="gh-logo gh-logo-empty">{s.appName.slice(0, 1)}</span>}
        <div className="gh-sum-name">
          <strong>{s.appName}</strong>
          <span>{s.fullName}</span>
        </div>
      </div>
      <div className="gh-sum-row">
        <span className="gh-chip">{s.framework}</span>
        {s.colors.map(c => <i key={c} className="gh-dot" style={{ background: c }} title={c} />)}
        {s.logo && <span className="gh-ok">Logo found ✓</span>}
      </div>
      {s.description && <p className="gh-desc">{s.description}</p>}
    </div>
  );
}

type Step = 'home' | 'token' | 'pick' | 'reading' | 'review';

interface Props {
  /** Build a splash from the connected repo. */
  onMakeSplash: (s: RepoSummary) => void;
  /** Send a question to the chat (answered with the repo in mind). */
  onAsk: (text: string) => void;
}

/** "GitHub" pill in the prompt box. Connects a repo so RippleOne designs and explains for that app. */
export function GitHubConnect({ onMakeSplash, onAsk }: Props) {
  const raw = useSyncExternalStore(subscribeConnection, connectionSnapshot, () => null);
  const conn = useMemo<RepoSummary | null>(() => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } }, [raw]);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('token');
  const [token, setToken] = useState('');
  const [remember, setRemember] = useState(false);
  const [repos, setRepos] = useState<RepoListItem[]>([]);
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState<RepoSummary | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Open toward the side with more room, never taller than that room (it scrolls inside instead).
  const [down, setDown] = useState(false);
  const [room, setRoom] = useState(560);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc); };
  }, [open]);

  function toggle() {
    if (open) { setOpen(false); return; }
    setError('');
    const saved = savedToken();
    if (saved && !token) { setToken(saved); setRemember(true); }
    setStep(conn ? 'home' : 'token');
    const r = wrap.current?.getBoundingClientRect();
    const above = (r?.top ?? 600) - 20, below = window.innerHeight - (r?.bottom ?? 0) - 20;
    setDown(below > above);
    setRoom(Math.max(240, Math.min(560, Math.max(above, below))));
    setOpen(true);
  }

  async function call<T>(body: object): Promise<T> {
    const res = await fetch('/api/github', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not reach GitHub. Try again.');
    return data as T;
  }

  async function findRepos() {
    setError(''); setBusy(true);
    try {
      const { repos } = await call<{ repos: RepoListItem[] }>({ token: token.trim() });
      setRepos(repos); setFilter(''); setStep('pick');
      rememberToken(remember ? token.trim() : null);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function readRepo(fullName: string) {
    setError(''); setStep('reading');
    try {
      const { summary } = await call<{ summary: RepoSummary }>({ token: token.trim(), repo: fullName });
      setDraft(summary); setStep('review');
      track('github');
    } catch (e) { setError((e as Error).message); setStep('pick'); }
  }

  const shown = repos.filter(r => r.fullName.toLowerCase().includes(filter.trim().toLowerCase()));
  const typedRepo = /^[\w.-]+\/[\w.-]+$/.test(filter.trim()) && !repos.some(r => r.fullName.toLowerCase() === filter.trim().toLowerCase());

  return (
    <div className="gh" ref={wrap}>
      <button type="button" className={`ghpill${conn ? ' on' : ''}`} onClick={toggle} aria-expanded={open}
        aria-label={conn ? `Connected to ${conn.fullName}` : 'Connect your GitHub repo'}>
        <GitHubMark size={14} />
        <span className="ghpill-text">{conn ? conn.fullName.split('/')[1] : 'GitHub'}</span>
        {conn && <i className="ghpill-dot" aria-hidden />}
      </button>

      {open && (
        <>
          <div className="gh-scrim" onPointerDown={() => setOpen(false)} />
          <div className={`gh-panel${down ? ' down' : ''}`} style={{ maxHeight: room }} role="dialog" aria-label="Connect your GitHub repo">
            <header>
              {(step === 'pick' || step === 'review') && (
                <button type="button" className="gh-icon" onClick={() => setStep(step === 'review' ? 'pick' : 'token')} aria-label="Back"><ArrowLeft size={16} /></button>
              )}
              <span className="gh-title"><GitHubMark size={16} />{step === 'home' ? 'Your app' : 'Connect your app'}</span>
              <button type="button" className="gh-icon" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
            </header>

            {step === 'home' && conn && (
              <>
                <Summary s={conn} />
                <div className="gh-actions">
                  <button type="button" className="gh-act primary" onClick={() => { setOpen(false); onMakeSplash(conn); }}><Sparkles size={15} /> Make my splash</button>
                  <button type="button" className="gh-act" onClick={() => { setOpen(false); onAsk('How do I add the splash to my app?'); }}><MessageCircle size={15} /> How do I add it to my app?</button>
                  <div className="gh-actrow">
                    <button type="button" className="gh-act small" onClick={() => { setStep('token'); setError(''); }}><RefreshCw size={14} /> Switch repo</button>
                    <button type="button" className="gh-act small" onClick={() => { setConnection(null); setOpen(false); }}><Unplug size={14} /> Disconnect</button>
                  </div>
                </div>
              </>
            )}

            {step === 'token' && (
              <div className="gh-tokenstep">
                {/* Not a <form>: this panel lives inside the chat box's form, and forms can't nest. */}
                <p className="gh-lead">RippleOne reads a few files from your repo (README, app config, colours and icon) to design a matching splash and explain how to add it.</p>
                <label className="gh-field">GitHub access token
                  <input type="password" value={token} onChange={e => setToken(e.target.value)} placeholder="github_pat_… or ghp_…" autoComplete="off" autoFocus
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (!busy && token.trim().length >= 10) findRepos(); } }} />
                </label>
                <label className="gh-check"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember on this device</label>
                {remember && <p className="gh-warn">Saved in this browser until you untick this. Don&apos;t remember it on a shared computer.</p>}
                <p className="gh-help"><Lock size={13} /><span>Make one in GitHub → Settings → Developer settings → <b>Fine-grained tokens</b>, with <b>Contents: Read-only</b> for your app&apos;s repo. It is only used to read the repo and is never saved on our servers.</span></p>
                {error && <div className="gh-error" role="alert">{error}</div>}
                <button type="button" className="gh-act primary" onClick={findRepos} disabled={busy || token.trim().length < 10}>{busy ? 'Checking…' : 'Find my repos'}</button>
              </div>
            )}

            {step === 'pick' && (
              <>
                <input className="gh-filter" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Search, or type owner/repo" autoFocus aria-label="Search your repos"
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (typedRepo) readRepo(filter.trim()); else if (shown[0]) readRepo(shown[0].fullName); } }} />
                <div className="gh-list">
                  {typedRepo && <button type="button" onClick={() => readRepo(filter.trim())}><strong>{filter.trim()}</strong><span>Use this repo</span></button>}
                  {shown.map(r => (
                    <button type="button" key={r.fullName} onClick={() => readRepo(r.fullName)}>
                      <strong>{r.fullName}{r.private && <Lock size={11} />}</strong>
                      <span>{[r.language, r.description].filter(Boolean).join(' · ') || 'No description'}</span>
                    </button>
                  ))}
                  {!shown.length && !typedRepo && <p className="gh-empty">No repos match. Type it as owner/repo.</p>}
                </div>
                {error && <div className="gh-error" role="alert">{error}</div>}
              </>
            )}

            {step === 'reading' && <div className="gh-reading"><span className="gh-spin" /> Reading your repo…</div>}

            {step === 'review' && draft && (
              <>
                <Summary s={draft} />
                <button type="button" className="gh-act primary" onClick={() => { setConnection(draft); setStep('home'); }}>Use this repo</button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
