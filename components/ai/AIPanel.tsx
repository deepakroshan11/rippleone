'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { ArrowUpRight, Check, Sparkles, Wand2 } from 'lucide-react';
import { RippleBadge } from '@/components/ai/RippleBadge';
import { track } from '@/lib/stats/client';
import type { Layer, Project, ProjectOperation } from '@/types/project';

type Mode = 'generate' | 'edit';

const GENERATE_EXAMPLES = [
  'Food delivery app called Bitebox, warm and friendly',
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
  /** Told whether a new design is being generated, so the editor can show progress on the stage. */
  onDesigning?: (designing: boolean) => void;
}

interface Status { engine: string; model: string }

export function AIPanel({ project, onOperations, onProject, initialPrompt, selectedLayer, onUndo, onIconRequest, onDesigning }: AIPanelProps) {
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
        track('ai_design', data.spec?.layout ? { layout: data.spec.layout } : undefined);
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
          track('ai_edit');
          setResult(data.explanation || `Applied ${data.operations.length} change(s).`);
        } else {
          setResult('No changes detected. Try naming a colour, the title, or timing.');
        }
      }
      setPrompt('');
    } catch (err) {
      track('ai_error', { mode });
      setError(err instanceof Error ? err.message : 'Unable to process prompt. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [mode, refine, spec, project, onOperations, onProject, isLoading, selectedLayer, onIconRequest]);

  useEffect(() => { onDesigning?.(isLoading && mode === 'generate'); }, [isLoading, mode, onDesigning]);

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

  return (
    <div className={`ai-panel${isLoading ? ' is-busy' : ''}`}>
      <div className="ai-head">
        <span className="ai-title"><Sparkles size={15} className="ai-spark" aria-hidden="true" /><span className="ai-title-text">AI Designer</span></span>
        <RippleBadge online={status ? !!isAI : null} small />
      </div>

      {onProject && (
        <div className={`ai-seg${mode === 'edit' ? ' right' : ''}`} role="group" aria-label="AI mode">
          <i className="ai-seg-pill" aria-hidden="true" />
          <button type="button" onClick={() => setMode('generate')} aria-pressed={mode === 'generate'}>Generate</button>
          <button type="button" onClick={() => setMode('edit')} aria-pressed={mode === 'edit'}>Edit current</button>
        </div>
      )}

      <div className="ai-form">
        <div className="ai-box">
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
          />
        </div>

        {mode === 'generate' && spec !== null && (
          <label className="ai-refine">
            <input type="checkbox" checked={refine} onChange={e => setRefine(e.target.checked)} />
            Refine the last design (uncheck to start fresh)
          </label>
        )}

        <button type="button" className="ai-go" onClick={() => run(prompt)} disabled={isLoading || !prompt.trim()} aria-busy={isLoading}>
          {isLoading
            ? <><span>{mode === 'generate' ? 'Designing' : 'Applying'}</span><span className="ai-dots" aria-hidden="true"><i /><i /><i /></span></>
            : <><Wand2 size={15} aria-hidden="true" /><span>{mode === 'generate' ? (spec && refine ? 'Refine Splash' : 'Generate Splash') : 'Apply AI Changes'}</span></>}
        </button>
      </div>

      {error && <div className="ai-note ai-error" role="alert" key={`e-${error}`}>{error}</div>}
      {warning && <div className="ai-note ai-warn" role="status">{warning}</div>}
      {result && (
        <div className="ai-note ai-result" role="status" key={`r-${result}`}>
          <span className="ai-result-icon" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
          <span className="ai-result-text">{result}</span>
          {mode === 'edit' && onUndo && <button type="button" className="st-btn ai-undo" onClick={() => { onUndo(); setResult(null); }}>Undo</button>}
        </div>
      )}

      <div className="ai-try">
        <div className="ai-try-label">{mode === 'generate' ? 'Try' : 'Quick edits'}</div>
        <div className="ai-chips" key={`${mode}-${selectedLayer?.id ?? ''}`}>
          {examples.map((action, i) => (
            <button
              type="button"
              key={action}
              className="ai-chip"
              style={{ animationDelay: `${i * 55}ms` }}
              onClick={() => (mode === 'generate' ? setPrompt(action) : run(action))}
              disabled={isLoading}
            >
              <span>{action}</span>
              <ArrowUpRight size={13} className="ai-chip-go" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
