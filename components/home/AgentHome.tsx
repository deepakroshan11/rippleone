'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import type { LibraryTemplate } from '@/lib/templates/splash-library';
import { AppShell, useStartPrompt } from '@/components/shell/AppShell';
import { TemplateGrid } from '@/components/templates/TemplateGrid';
import { RippleBadge } from '@/components/ai/RippleBadge';

const PLACEHOLDERS = [
  'Create a splash screen for my food delivery app, Bitebox',
  'A movie ticket booking app called Showtyme, bold red',
  'Calm meditation app named Stillwater, soft teal',
  'Grocery delivery in 10 minutes, bright and friendly',
];

/**
 * The "One" in the home title dances: its letters hop and wobble like jelly, rest,
 * then dance again. Touching the title with the cursor or a finger calms them back
 * to normal (smoothly, from whatever pose they were in); they start again when the
 * cursor leaves, or a moment after the finger lifts. Off for reduced motion (CSS).
 */
function DancingOne() {
  const ref = useRef<HTMLSpanElement>(null);
  const wake = useRef<number | undefined>(undefined);

  useEffect(() => {
    const title = ref.current?.closest('h1');
    const el = ref.current;
    if (!title || !el) return;
    const calm = () => {
      window.clearTimeout(wake.current);
      if (el.classList.contains('calm')) return;
      const letters = [...el.querySelectorAll<HTMLElement>('i')];
      const poses = letters.map(i => getComputedStyle(i).transform);
      el.classList.add('calm');
      letters.forEach((i, k) => {
        if (poses[k] && poses[k] !== 'none') i.animate([{ transform: poses[k] }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
      });
    };
    const resume = (e: PointerEvent) => {
      window.clearTimeout(wake.current);
      wake.current = window.setTimeout(() => el.classList.remove('calm'), e.pointerType === 'mouse' ? 200 : 1500);
    };
    title.addEventListener('pointerenter', calm);
    title.addEventListener('pointerdown', calm);
    title.addEventListener('pointerleave', resume);
    title.addEventListener('pointercancel', resume);
    return () => {
      window.clearTimeout(wake.current);
      title.removeEventListener('pointerenter', calm);
      title.removeEventListener('pointerdown', calm);
      title.removeEventListener('pointerleave', resume);
      title.removeEventListener('pointercancel', resume);
    };
  }, []);

  return (
    <span ref={ref} className="ah-one" aria-hidden="true">
      <i>O</i><i>n</i><i>e</i>
    </span>
  );
}

type Msg = { role: 'user' | 'assistant'; text: string; suggestions?: string[] };

export function AgentHome({ templates }: { templates: LibraryTemplate[] }) {
  const start = useStartPrompt();
  const [prompt, setPrompt] = useState('');
  const [online, setOnline] = useState<boolean | null>(null);
  const [hint, setHint] = useState(0);
  const [chat, setChat] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);

  async function send(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    const next: Msg[] = [...chat, { role: 'user', text: value }];
    setChat(next);
    setPrompt('');
    setBusy(true);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.map(({ role, text }) => ({ role, text })) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'failed');
      setChat([...next, { role: 'assistant', text: data.reply, suggestions: data.suggestions }]);
      if (data.action === 'build' && data.brief) start(data.brief);
      else setBusy(false);
    } catch {
      // Chat unavailable: fall back to building straight from what was typed.
      start(next.filter(m => m.role === 'user').map(m => m.text).join('. '));
    }
  }

  useEffect(() => {
    fetch('/api/ai/status').then(r => r.json())
      .then(s => setOnline(s.engine !== 'built-in'))
      .catch(() => setOnline(false));
    const id = setInterval(() => setHint(h => (h + 1) % PLACEHOLDERS.length), 4000);
    return () => clearInterval(id);
  }, []);

  return (
    <AppShell>
      <style>{CSS}</style>
      <section className="ah-hero">
        <h1 className="ah-title" aria-label="RippleOne"><span aria-hidden="true">Ripple</span><DancingOne /></h1>
        <p className="ah-sub">The Splash Screen Agent</p>

        {chat.length > 0 && (
          <div className="ah-chat" aria-live="polite">
            {chat.map((m, i) => (
              <div key={i} className={`ah-msg ${m.role}`}>
                <div className="ah-bubble">{m.text}</div>
                {m.suggestions && i === chat.length - 1 && !busy && (
                  <div className="ah-sugs">
                    {m.suggestions.map(s => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="ah-msg assistant"><div className="ah-bubble ah-typing"><span /><span /><span /></div></div>}
          </div>
        )}

        <form className="ah-composer" onSubmit={e => { e.preventDefault(); send(prompt); }}>
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(prompt); }
            }}
            placeholder={chat.length ? 'Reply…' : PLACEHOLDERS[hint]}
            rows={3}
            maxLength={1500}
            aria-label="Describe your app"
            autoFocus
          />
          <div className="ah-bar">
            <span className="ah-tip">Name · what it does · vibe</span>
            <span className="ah-right">
              <RippleBadge online={online} />
              <button type="submit" className="ah-send" disabled={!prompt.trim() || busy} aria-label="Generate splash">
                <ArrowUp size={16} strokeWidth={2.4} />
              </button>
            </span>
          </div>
        </form>
      </section>

      <TemplateGrid templates={templates} centeredChips />
    </AppShell>
  );
}

const CSS = `
.ah-hero { max-width: 660px; margin: 0 auto; padding: 13vh 16px 8px; text-align: center; }
.ah-title { font-family: var(--font-serif); font-weight: 400; font-size: 72px; line-height: 1; letter-spacing: -0.01em; cursor: default; user-select: none; -webkit-tap-highlight-color: transparent; }
.ah-one { display: inline-block; white-space: nowrap; }
.ah-one i { display: inline-block; font-style: normal; transform-origin: 50% 90%; animation: ah-dance 2.6s cubic-bezier(.3,.7,.4,1) 1.2s infinite; }
.ah-one i:nth-child(2) { animation-delay: 1.32s; }
.ah-one i:nth-child(3) { animation-delay: 1.44s; }
.ah-one.calm i { animation: none; }
/* hop, squash on landing, wobble, a little twist, then rest */
@keyframes ah-dance {
  0%   { transform: none; }
  6%   { transform: translateY(-26%) rotate(-9deg) scale(.94, 1.08); }
  12%  { transform: translateY(0) scale(1.14, .84); }
  17%  { transform: translateY(-12%) rotate(8deg) scale(.97, 1.04); }
  22%  { transform: translateY(0) rotate(-5deg) scale(1.06, .95); }
  27%  { transform: rotate(4deg); }
  32%  { transform: rotate(-2deg); }
  37%, 100% { transform: none; }
}
@media (prefers-reduced-motion: reduce) { .ah-one i { animation: none; } }
.ah-sub { margin-top: 14px; font-size: 16px; color: var(--color-text-secondary); }
.ah-composer { margin-top: 30px; text-align: left; background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 18px;
  box-shadow: var(--shadow-md); padding: 14px 14px 10px; transition: border-color .15s, box-shadow .15s; }
.ah-composer:focus-within { border-color: var(--color-border-active); box-shadow: var(--shadow-lg); }
.ah-composer textarea { width: 100%; border: 0; outline: 0; resize: none; font: inherit; font-size: 15px; line-height: 1.5;
  color: var(--color-text-primary); background: transparent; padding: 2px 4px; }
.ah-composer textarea::placeholder { color: var(--color-text-faint); }
.ah-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
.ah-tip { font-size: 11.5px; color: var(--color-text-faint); padding-left: 4px; }
.ah-right { display: flex; align-items: center; gap: 8px; }
.ah-send { width: 32px; height: 32px; border-radius: 50%; border: 0; display: grid; place-items: center; cursor: pointer;
  background: var(--color-text-primary); color: var(--color-bg-card); transition: transform .15s, background .15s; }
.ah-send:hover:not(:disabled) { transform: scale(1.06); background: #1A1612; }
.ah-send:disabled { background: var(--color-bg-overlay); color: var(--color-text-faint); cursor: default; }
.ah-chat { margin-top: 26px; display: flex; flex-direction: column; gap: 10px; text-align: left; }
.ah-msg { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.ah-msg.user { align-items: flex-end; }
.ah-bubble { max-width: 85%; padding: 9px 14px; border-radius: 16px; font-size: 14.5px; line-height: 1.45;
  background: var(--color-bg-elevated); color: var(--color-text-primary); }
.ah-msg.user .ah-bubble { background: var(--color-text-primary); color: var(--color-bg-card); }
.ah-sugs { display: flex; flex-wrap: wrap; gap: 6px; }
.ah-sugs button { font: inherit; font-size: 12.5px; padding: 6px 11px; border-radius: 999px; cursor: pointer;
  border: 1px solid var(--color-border); background: var(--color-bg-card); color: var(--color-text-primary); }
.ah-sugs button:hover { border-color: rgba(0,0,0,.25); }
.ah-typing { display: inline-flex; gap: 4px; padding: 12px 14px; }
.ah-typing span { width: 6px; height: 6px; border-radius: 50%; background: #AEAEB2; animation: ahdot 1s infinite; }
.ah-typing span:nth-child(2) { animation-delay: .15s; } .ah-typing span:nth-child(3) { animation-delay: .3s; }
@keyframes ahdot { 0%,80%,100% { opacity: .3; } 40% { opacity: 1; } }
@media (max-width: 860px) { .ah-title { font-size: 52px; } }
`;
