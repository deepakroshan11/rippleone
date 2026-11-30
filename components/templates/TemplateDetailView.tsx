'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, RotateCcw, Sparkles } from 'lucide-react';
import type { Project, ProjectOperation } from '@/types/project';
import type { TemplateDefinition } from '@/templates/registry';
import { TemplateMotionPlayer } from '@/components/templates/TemplateMotionPlayer';
import { AppShell } from '@/components/shell/AppShell';
import { TYPE_COLOR } from '@/components/studio/TimelinePanel';
import { applyOperations } from '@/lib/engine/apply-operations';
import { track } from '@/lib/stats/client';

const SUGGESTIONS = [
  'Change the brand colour to emerald',
  'Warm cream background',
  'Speed it up to 2.5 seconds',
  'Make the logo 20% larger',
  'Use an editorial serif font',
];

/** One template: live preview, AI tweaks and a look at its timeline, then open it in the editor. */
export function TemplateDetailView({ template }: { template: TemplateDefinition }) {
  const router = useRouter();
  const [project, setProject] = useState<Project>(template.project);
  const [modified, setModified] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [playerKey, setPlayerKey] = useState(0);

  async function customise(text = prompt) {
    if (!text.trim() || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/ai/modify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text, project }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not change the template. Try again in a moment.');
      if (data.operations?.length) {
        setProject(applyOperations(project, data.operations as ProjectOperation[]));
        setModified(true);
        setPlayerKey(k => k + 1);
        setNote({ ok: true, text: data.explanation || `Made ${data.operations.length} changes.` });
        track('ai_edit');
      } else {
        setNote({ ok: true, text: 'Nothing needed to change.' });
      }
    } catch (e) {
      track('ai_error', { mode: 'template' });
      setNote({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setProject(template.project);
    setModified(false);
    setNote(null);
    setPlayerKey(k => k + 1);
  }

  function openEditor() {
    if (modified) {
      try { localStorage.setItem(`custom_project_${template.slug}`, JSON.stringify(project)); } catch { /* storage full or blocked */ }
      router.push(`/editor/template/${template.slug}?variant=custom`);
    } else {
      router.push(`/editor/template/${template.slug}`);
    }
  }

  const seconds = (project.duration / 1000).toFixed(1);
  const stats = [
    ['Length', `${seconds}s`],
    ['Size', `${project.canvas.width}×${project.canvas.height}`],
    ['Ratio', template.aspectRatio],
    ['Layers', String(project.layers.length)],
  ];

  return (
    <AppShell>
      <div className="td">
        <header className="td-head">
          <Link href="/templates" className="td-back"><ArrowLeft size={15} /> Templates</Link>
          <div className="td-titlerow">
            <div className="td-titles">
              <h1>{project.name || template.name}</h1>
              <p>{template.category} · {template.aspectRatio} · {seconds}s</p>
            </div>
            <div className="td-actions">
              {modified && <button className="td-btn ghost" onClick={reset}><RotateCcw size={15} /> Reset</button>}
              <button className="td-btn primary" onClick={openEditor}>Use this template <ArrowRight size={15} /></button>
            </div>
          </div>
        </header>

        <div className="td-grid">
          <section className="td-preview">
            <div className="td-player">
              <TemplateMotionPlayer key={playerKey} project={project} autoplayOnHover={false} autoPlay loop />
            </div>
            <dl className="td-stats">
              {stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </section>

          <div className="td-side">
            <section className="td-card">
              <div className="td-cardhead">
                <span className="td-ai"><Sparkles size={15} /></span>
                <div><h2>Change it with AI</h2><p>Describe a change: colour, font, speed or text.</p></div>
              </div>
              <form className="td-ask" onSubmit={e => { e.preventDefault(); customise(); }}>
                <input value={prompt} onChange={e => setPrompt(e.target.value)} disabled={busy} aria-label="Describe a change"
                  placeholder="e.g. Make the background deep navy" />
                <button type="submit" className="td-btn primary" disabled={busy || !prompt.trim()}>{busy ? 'Working…' : 'Apply'}</button>
              </form>
              <div className="td-chips">
                {SUGGESTIONS.map(s => <button key={s} type="button" disabled={busy} onClick={() => { setPrompt(s); customise(s); }}>{s}</button>)}
              </div>
              {note && <div className={`td-note${note.ok ? '' : ' bad'}`} role="status">{note.text}</div>}
            </section>

            <section className="td-card">
              <h2>How it moves</h2>
              <p className="td-sub">Each layer and when it plays, across {seconds} seconds.</p>
              <div className="td-ruler">{[0, 0.25, 0.5, 0.75, 1].map(f => <span key={f}>{(project.duration * f / 1000).toFixed(1)}s</span>)}</div>
              <div className="td-tracks">
                {project.layers.map(layer => {
                  const left = Math.max(0, Math.min(100, layer.timeline.start / project.duration * 100));
                  const width = Math.max(6, Math.min(100 - left, layer.timeline.duration / project.duration * 100));
                  const c = TYPE_COLOR[layer.type] ?? '#6F655A';
                  return (
                    <div key={layer.id} className="td-track">
                      <span className="td-tname" title={layer.name}>{layer.name}</span>
                      <span className="td-lane">
                        <i style={{ left: `${left}%`, width: `${width}%`, background: `linear-gradient(90deg, ${c}cc, ${c})` }}>
                          {layer.animation?.enter && layer.animation.enter !== 'none' ? layer.animation.enter : 'hold'}
                        </i>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="td-cta">
              <div><strong>Make it yours</strong><span>Open the editor to change anything and export for Android, iOS or Flutter.</span></div>
              <button className="td-btn primary" onClick={openEditor}>Open in editor <ArrowRight size={15} /></button>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
