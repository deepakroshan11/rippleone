'use client';

import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import type { LibraryTemplate } from '@/lib/templates/splash-library';
import { AppShell, useStartPrompt } from '@/components/shell/AppShell';
import { TemplateGrid } from '@/components/templates/TemplateGrid';

const PLACEHOLDERS = [
  'Create a splash screen for VoxAI, a Tamil voice-cloning studio',
  'A movie ticket booking app called Showtyme, bold red',
  'Calm meditation app named Stillwater, soft teal',
  'Grocery delivery in 10 minutes, bright and friendly',
];

export function AgentHome({ templates }: { templates: LibraryTemplate[] }) {
  const start = useStartPrompt();
  const [prompt, setPrompt] = useState('');
  const [engine, setEngine] = useState<string | null>(null);
  const [hint, setHint] = useState(0);

  useEffect(() => {
    fetch('/api/ai/status').then(r => r.json())
      .then(s => setEngine(s.engine === 'built-in' ? 'Built-in' : `${s.engine[0].toUpperCase()}${s.engine.slice(1)}`))
      .catch(() => setEngine(null));
    const id = setInterval(() => setHint(h => (h + 1) % PLACEHOLDERS.length), 4000);
    return () => clearInterval(id);
  }, []);

  return (
    <AppShell>
      <style>{CSS}</style>
      <section className="ah-hero">
        <h1 className="ah-title">RippleOne</h1>
        <p className="ah-sub">The Splash Screen Agent</p>

        <form className="ah-composer" onSubmit={e => { e.preventDefault(); start(prompt); }}>
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); start(prompt); }
            }}
            placeholder={PLACEHOLDERS[hint]}
            rows={3}
            maxLength={1500}
            aria-label="Describe your app"
            autoFocus
          />
          <div className="ah-bar">
            <span className="ah-tip">Name · what it does · vibe</span>
            <span className="ah-right">
              {engine && <span className="ah-pill"><span className="ah-dot" />{engine}</span>}
              <button type="submit" className="ah-send" disabled={!prompt.trim()} aria-label="Generate splash">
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
.ah-title { font-family: var(--font-serif); font-weight: 400; font-size: 72px; line-height: 1; letter-spacing: -0.01em; }
.ah-sub { margin-top: 14px; font-size: 16px; color: var(--color-text-secondary); }
.ah-composer { margin-top: 30px; text-align: left; background: #fff; border: 1px solid var(--color-border); border-radius: 18px;
  box-shadow: var(--shadow-md); padding: 14px 14px 10px; transition: border-color .15s, box-shadow .15s; }
.ah-composer:focus-within { border-color: rgba(0,0,0,.16); box-shadow: var(--shadow-lg); }
.ah-composer textarea { width: 100%; border: 0; outline: 0; resize: none; font: inherit; font-size: 15px; line-height: 1.5;
  color: var(--color-text-primary); background: transparent; padding: 2px 4px; }
.ah-composer textarea::placeholder { color: #A1A1A6; }
.ah-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
.ah-tip { font-size: 11.5px; color: #AEAEB2; padding-left: 4px; }
.ah-right { display: flex; align-items: center; gap: 8px; }
.ah-pill { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--color-text-secondary);
  background: var(--color-bg-elevated); border-radius: 999px; padding: 4px 10px; }
.ah-dot { width: 6px; height: 6px; border-radius: 50%; background: #30D158; }
.ah-send { width: 32px; height: 32px; border-radius: 50%; border: 0; display: grid; place-items: center; cursor: pointer;
  background: var(--color-text-primary); color: #fff; transition: transform .15s, background .15s; }
.ah-send:hover:not(:disabled) { transform: scale(1.06); background: #000; }
.ah-send:disabled { background: var(--color-bg-overlay); color: #AEAEB2; cursor: default; }
@media (max-width: 860px) { .ah-title { font-size: 52px; } }
`;
