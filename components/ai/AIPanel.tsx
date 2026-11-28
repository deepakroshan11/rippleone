'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import type { Layer, Project, ProjectOperation } from '@/types/project';

type Mode = 'generate' | 'edit';

const GENERATE_EXAMPLES = [
  'VoxAI — voice cloning studio, retro recording vibe',
  'Fitness tracker for busy moms, calm and warm',
  'Crypto trading game, neon cyberpunk',
  'Luxury hotel booking app called Aurelle',
];

const EDIT_ACTIONS = [
  'Make the background deep navy',
  'Speed it up to 2 seconds',
  'Make the brand name bigger',
  'Use a softer, minimal look',
];

interface AIPanelProps {
  project: Project;
  onOperations: (ops: ProjectOperation[]) => void;
  /** Receives a fully generated project (shown as an AI preview). */
  onProject?: (project: Project) => void;
  /** Element selected on the canvas — AI edits target it. */
  selectedLayer?: Layer | null;
  /** Undo the last change (shown after an AI edit). */
  onUndo?: () => void;
  /** Handle "change this icon to …" locally; return true if handled. */
  onIconRequest?: (text: string) => boolean;
  /** Generate this immediately on mount (prompt typed on the home page). */
  initialPrompt?: string;
}

interface Status { engine: string; model: string }

export function AIPanel({ project, onOperations, onProject, initialPrompt, selectedLayer, onUndo, onIconRequest }: AIPanelProps) {
  const [mode, setMode] = useState<Mode>(onProject ? 'generate' : 'edit');
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [spec, setSpec] = useState<unknown>(null);
  const [refine, setRefine] = useState(true);
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    fetch('/api/ai/status').then(r => r.json()).then(setStatus).catch(() => setStatus(null));
  }, []);

  const run = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;
    setIsLoading(true);
    setError(null);
    setResult(null);
    setWarning(null);

    try {
      if (mode === 'edit' && onIconRequest?.(text)) {
        setResult('Icon changed. Undo anytime.');
        setPrompt('');
        return;
      }
      if (mode === 'generate') {
        const res = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: text, spec: refine && spec ? spec : undefined }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Generation failed');
        setSpec(data.spec);
        onProject?.(data.project);
        setResult(data.explanation || 'Splash generated. Apply it to keep it.');
        if (data.warning) setWarning(data.warning);
      } else {
        const res = await fetch('/api/ai/modify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // Tell the AI which element the user means ("this", "it") when something is selected.
        body: JSON.stringify({ prompt: selectedLayer
          ? `The user selected the layer with id "${selectedLayer.id}" (${selectedLayer.name}, a ${selectedLayer.type} layer). Apply this request to that layer: ${text}`
          : text, project }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'AI request failed');
        if (data.operations?.length) {
          onOperations(data.operations);
          setResult(data.explanation || `Applied ${data.operations.length} change(s).`);
        } else {
          setResult('No changes detected. Try naming a colour, the title, or timing.');
        }
      }
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process prompt. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [mode, refine, spec, project, onOperations, onProject, isLoading, selectedLayer, onIconRequest]);

  const startedRef = useRef(false);
  useEffect(() => {
    if (!initialPrompt || startedRef.current) return;
    startedRef.current = true;
    run(initialPrompt);
  }, [initialPrompt, run]);

  const isAI = status && status.engine !== 'built-in';
  // Suggestions that fit what is selected right now.
  const contextual = !selectedLayer ? EDIT_ACTIONS
    : selectedLayer.type === 'text' ? ['Make this text bigger', 'Use an elegant serif font', 'Make it white', 'Animate it with a pop']
    : selectedLayer.type === 'image' ? ['Change this icon to a coffee cup', 'Make it bigger', 'Make it float gently', 'Remove it']
    : ['Make it brand blue', 'Make it more rounded', 'Make it fade in slowly', 'Remove it'];
  const examples = mode === 'generate' ? GENERATE_EXAMPLES : contextual;
  const placeholder = mode === 'edit' && selectedLayer
    ? `Editing "${selectedLayer.name}" — say what to change (e.g. ${selectedLayer.type === 'image' ? 'make it a rocket' : selectedLayer.type === 'text' ? 'say Hello World' : 'make it pink'})`
    : mode === 'generate'
    ? (spec && refine ? 'e.g. make it warmer, add a tagline "Hear the future"' : 'Describe your app: name, what it does, the vibe…')
    : 'e.g. change the title to Ripple, navy background, faster motion';

  const chip = (active: boolean): React.CSSProperties => ({
    flex: 1, padding: '0.4rem', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
    fontFamily: 'var(--font-sans)', borderRadius: 6,
    border: `1px solid ${active ? 'var(--color-border-active)' : 'var(--color-border)'}`,
    background: active ? 'var(--color-bg-elevated)' : 'transparent',
    color: active ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
  });

  const note = (color: string): React.CSSProperties => ({
    padding: '0.5rem 0.75rem', borderRadius: 6, fontSize: '0.75rem', lineHeight: 1.4,
    marginBottom: '0.75rem', color, background: `${color}14`, border: `1px solid ${color}40`,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '0.875rem', overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--color-text-primary)' }}>AI Designer</span>
        <span
          title={status ? `${status.engine} · ${status.model}` : 'Checking…'}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 8px', borderRadius: 999,
            fontSize: '0.68rem', fontWeight: 500,
            color: isAI ? '#34D399' : '#FBBF24',
            background: isAI ? 'rgba(52,211,153,0.1)' : 'rgba(251,191,36,0.1)',
            border: `1px solid ${isAI ? 'rgba(52,211,153,0.3)' : 'rgba(251,191,36,0.3)'}`,
          }}
        >
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'currentColor' }} />
          {status ? (isAI ? status.engine : 'Built-in') : '…'}
        </span>
      </div>

      {onProject && (
        <div style={{ display: 'flex', gap: 6, marginBottom: '0.75rem' }}>
          <button style={chip(mode === 'generate')} onClick={() => setMode('generate')} aria-pressed={mode === 'generate'}>Generate</button>
          <button style={chip(mode === 'edit')} onClick={() => setMode('edit')} aria-pressed={mode === 'edit'}>Edit current</button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.875rem' }}>
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(prompt); }
          }}
          placeholder={placeholder}
          disabled={isLoading}
          rows={4}
          maxLength={1500}
          aria-label="AI prompt"
          style={{
            width: '100%', padding: '0.625rem 0.75rem', background: 'var(--color-bg-elevated)',
            border: '1px solid var(--color-border)', borderRadius: 8, color: 'var(--color-text-primary)',
            fontFamily: 'var(--font-sans)', fontSize: '0.8rem', resize: 'none', outline: 'none', lineHeight: 1.5,
          }}
        />

        {mode === 'generate' && spec !== null && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', color: 'var(--color-text-secondary)', cursor: 'pointer' }}>
            <input type="checkbox" checked={refine} onChange={e => setRefine(e.target.checked)} />
            Refine the last design (uncheck to start fresh)
          </label>
        )}

        <button
          onClick={() => run(prompt)}
          disabled={isLoading || !prompt.trim()}
          className="btn btn-primary"
          style={{ width: '100%', padding: '0.5rem', fontSize: '0.8rem' }}
        >
          {isLoading
            ? (mode === 'generate' ? 'Designing…' : 'Applying…')
            : mode === 'generate' ? (spec && refine ? 'Refine Splash' : 'Generate Splash') : 'Apply AI Changes'}
        </button>
      </div>

      {error && <div style={note('#F87171')}>{error}</div>}
      {warning && <div style={note('#FBBF24')}>{warning}</div>}
      {result && (
        <div style={{ ...note('#0A84FF'), display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ flex: 1 }}>{result}</span>
          {mode === 'edit' && onUndo && <button className="st-btn" style={{ height: 26 }} onClick={() => { onUndo(); setResult(null); }}>Undo</button>}
        </div>
      )}

      <div style={{ marginTop: 'auto' }}>
        <div style={{
          fontSize: '0.68rem', color: 'var(--color-text-muted)', marginBottom: '0.5rem',
          textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600,
        }}>
          {mode === 'generate' ? 'Try' : 'Quick edits'}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {examples.map(action => (
            <button
              key={action}
              onClick={() => (mode === 'generate' ? setPrompt(action) : run(action))}
              disabled={isLoading}
              style={{
                background: 'var(--color-bg-elevated)', border: '1px solid var(--color-border)', borderRadius: 6,
                color: 'var(--color-text-secondary)', fontSize: '0.75rem', padding: '0.375rem 0.625rem',
                textAlign: 'left', cursor: 'pointer', fontFamily: 'var(--font-sans)',
              }}
            >
              {action}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
