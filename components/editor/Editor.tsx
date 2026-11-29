'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft, Download, Grid3x3, Hand, Layers as LayersIcon, Pause, Play, Plus, Redo2, Repeat, Save, SkipBack, SkipForward,
  Sparkles, StepBack, StepForward, Undo2, Upload, Palette, SlidersHorizontal, GanttChart, Maximize2, Check,
} from 'lucide-react';
import { ProjectSchema } from '@/lib/validation/project-schema';
import type { Background, Layer, Project, ProjectOperation } from '@/types/project';
import { applyOperations } from '@/lib/engine/apply-operations';
import {
  addLayer, duplicateLayer, moveLayerZ, removeLayer, setDuration, splitLayer, updateLayer,
} from '@/lib/engine/layer-ops';
import { AIPanel } from '@/components/ai/AIPanel';
import { StageView } from '@/components/studio/StageView';
import { TimelinePanel } from '@/components/studio/TimelinePanel';
import { Inspector } from '@/components/studio/Inspector';
import { ElementsPanel, LayersPanel } from '@/components/studio/LeftPanels';
import { ExportDialog } from '@/components/studio/ExportDialog';
import { ImportDialog, type ImportMode } from '@/components/studio/ImportDialog';
import { DesignPanel } from '@/components/studio/DesignPanel';
import { ContextBar } from '@/components/studio/ContextBar';
import { DesignColoursContext } from '@/components/studio/ColorWheel';
import { getConnection } from '@/lib/github/connection';

/** A splash made from a connected GitHub repo uses the app's real icon (asked for by the home page). */
function withRepoLogo(p: Project): Project {
  let asked = false;
  try { asked = sessionStorage.getItem('rippleone_use_repo_logo') === '1'; sessionStorage.removeItem('rippleone_use_repo_logo'); } catch { /* ignore */ }
  const logo = asked ? getConnection()?.logo : null;
  if (!logo) return p;
  return { ...p, layers: p.layers.map(l => l.type === 'image' && /app icon|logo|\bmark\b|emblem/i.test(l.name)
    ? { ...l, props: { ...l.props, src: logo, objectFit: 'contain' as const } } : l) };
}
import { FullscreenPreview } from '@/components/templates/FullscreenPreview';
import { buildProjectFromSpec } from '@/lib/ai/spec-builder';
import { SplashSpecSchema, type SplashSpec } from '@/lib/ai/splash-spec';
import { ICON_NAMES } from '@/lib/graphics/icon-data';

interface EditorProps {
  initialProject: Project;
  initialPanel?: 'layers' | 'ai' | 'export';
  /** Open the Import dialog straight away (home page "Import from Figma or Canva"). */
  initialImport?: boolean;
  /** Prompt from the home page: generated on open and applied directly. */
  initialPrompt?: string;
}

// ---------- history (one undo step per gesture) ----------
interface State { project: Project; past: Project[]; future: Project[]; gesture: Project | null }
type Action =
  | { type: 'edit'; fn: (p: Project) => Project; final: boolean }
  | { type: 'replace'; project: Project; record: boolean }
  | { type: 'undo' } | { type: 'redo' };

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'edit': {
      const next = a.fn(s.project);
      if (next === s.project) {
        // A gesture that ends without a further change still becomes one undo step.
        return a.final && s.gesture ? { project: s.project, past: [...s.past.slice(-79), s.gesture], future: [], gesture: null } : s;
      }
      if (!a.final) return { ...s, project: next, gesture: s.gesture ?? s.project };
      return { project: next, past: [...s.past.slice(-79), s.gesture ?? s.project], future: [], gesture: null };
    }
    case 'replace':
      return a.record
        ? { project: a.project, past: [...s.past.slice(-79), s.project], future: [], gesture: null }
        : { ...s, project: a.project, gesture: null };
    case 'undo':
      if (!s.past.length) return s;
      return { project: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.project, ...s.future], gesture: null };
    case 'redo':
      if (!s.future.length) return s;
      return { project: s.future[0], past: [...s.past, s.project], future: s.future.slice(1), gesture: null };
  }
}

/**
 * Keep the design (project.spec) in step with edits made to its layers — by the AI or by hand —
 * so a later Design-panel change rebuilds *with* those edits instead of reverting them.
 * Synced: name, tagline, background colour, title colour.
 */
function syncSpec(p: Project): Project {
  const parsed = p.spec ? SplashSpecSchema.safeParse(p.spec) : null;
  if (!parsed?.success) return p;
  const spec = parsed.data;
  const built = buildProjectFromSpec(spec);
  const textOf = (proj: Project, name: string) => proj.layers.find(l => l.name === name && l.type === 'text') as (Layer & { props: { content: string; color: string } }) | undefined;
  const next: SplashSpec = { ...spec, palette: { ...spec.palette } };
  let changed = false;
  const title = textOf(p, 'Brand Name'), builtTitle = textOf(built, 'Brand Name');
  // Only when this layout shows the full name in the title (not e.g. the ticket-box split).
  if (title && builtTitle && builtTitle.props.content.toUpperCase() === spec.appName.toUpperCase()
      && title.props.content.toUpperCase() !== builtTitle.props.content.toUpperCase() && title.props.content.trim()) {
    next.appName = title.props.content.trim().slice(0, 24); changed = true;
  }
  const tag = textOf(p, 'Tagline'), builtTag = textOf(built, 'Tagline');
  if (tag && builtTag && spec.tagline && builtTag.props.content.toUpperCase() === spec.tagline.toUpperCase()
      && tag.props.content.toUpperCase() !== builtTag.props.content.toUpperCase()) {
    next.tagline = tag.props.content.trim().slice(0, 48); changed = true;
  }
  if (title && builtTitle && /^#[0-9a-f]{6}$/i.test(title.props.color) && title.props.color.toUpperCase() !== builtTitle.props.color.toUpperCase()) {
    next.palette.text = title.props.color.toUpperCase(); changed = true;
  }
  const bg = p.background, bbg = built.background;
  if (JSON.stringify(bg) !== JSON.stringify(bbg)) {
    if (bg.type === 'solid' && /^#[0-9a-f]{6}$/i.test(bg.color)) {
      next.palette.background = bg.color.toUpperCase(); next.palette.backgroundEnd = bg.color.toUpperCase(); next.backgroundStyle = 'solid'; changed = true;
    } else if (bg.type === 'gradient' && bg.stops.length >= 2) {
      const [a, b] = [bg.stops[0].color, bg.stops[bg.stops.length - 1].color];
      if (/^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b)) {
        // radial gradients run backgroundEnd → background (see spec-builder)
        if (bg.direction === 'radial') { next.palette.backgroundEnd = a.toUpperCase(); next.palette.background = b.toUpperCase(); next.backgroundStyle = 'radial'; }
        else { next.palette.background = a.toUpperCase(); next.palette.backgroundEnd = b.toUpperCase(); next.backgroundStyle = 'gradient'; }
        changed = true;
      }
    }
  }
  return changed ? { ...p, spec: next } : p;
}

const pad = (n: number) => String(n).padStart(2, '0');
function timecode(ms: number, fps: number) {
  const s = Math.floor(ms / 1000);
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}:${pad(Math.floor((ms % 1000) / (1000 / fps)))}`;
}

type LeftTab = 'layers' | 'elements' | 'ai';

export default function Editor({ initialProject, initialPanel = 'layers', initialPrompt, initialImport = false }: EditorProps) {
  const [state, dispatch] = useReducer(reducer, { project: initialProject, past: [], future: [], gesture: null });
  const { project } = state;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [time, setTime] = useState(Math.round((initialProject.duration || 3000) * 0.7));
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [guides, setGuides] = useState(false);
  const [interactive, setInteractive] = useState(false);
  const [tab, setTab] = useState<LeftTab>(initialPanel === 'ai' || initialPrompt ? 'ai' : 'layers');
  // Phone layout: which panel fills the area under the preview (CSS shows it only on small screens).
  const [sheet, setSheet] = useState<'timeline' | 'design' | 'left'>(initialPrompt ? 'left' : 'timeline');
  const openLeft = (t: LeftTab) => { setTab(t); setSheet('left'); };
  const [aiVariant, setAiVariant] = useState<Project | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(initialImport);
  const [fullPreview, setFullPreview] = useState(false);
  const closeFull = useCallback(() => setFullPreview(false), []);
  const [saved, setSaved] = useState(false);
  const [designing, setDesigning] = useState(false);

  const shown = aiVariant ?? project;
  // Quick picks in every colour wheel: the design palette first, then colours the layers use.
  const designColours = useMemo(() => {
    const out: string[] = [];
    const pal = (project.spec as { palette?: Record<string, unknown> } | undefined)?.palette;
    if (pal) for (const v of Object.values(pal)) if (typeof v === 'string') out.push(v);
    for (const l of project.layers) {
      const p = l.props as unknown as Record<string, unknown>;
      for (const k of ['color', 'fill', 'stroke']) if (typeof p[k] === 'string') out.push(p[k] as string);
    }
    return out;
  }, [project.spec, project.layers]);
  const fps = project.canvas.fps || 30;
  const selected = project.layers.find(l => l.id === selectedId) ?? null;
  const edit = useCallback((fn: (p: Project) => Project, final = true) =>
    dispatch({ type: 'edit', fn: final ? (p: Project) => syncSpec(fn(p)) : fn, final }), []);

  // Restore a saved project (?saved=id) or a customised template (?variant=custom).
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const savedId = params.get('saved');
      const key = savedId ? `project-${savedId}` : params.get('variant') === 'custom'
        ? `custom_project_${window.location.pathname.split('/').pop()}` : null;
      const raw = key ? localStorage.getItem(key) : null;
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.layers && parsed?.canvas) dispatch({ type: 'replace', project: parsed, record: false });
    } catch (e) {
      console.warn('Could not restore project', e);
    }
  }, []);

  // ---------- playback ----------
  const timeRef = useRef(time);
  useEffect(() => { timeRef.current = time; }, [time]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const D = shown.duration;
    const tick = (now: number) => {
      const next = timeRef.current + (now - last) * speed;
      last = now;
      if (next >= D) {
        if (loop) { timeRef.current = 0; setTime(0); } else { setTime(D); setPlaying(false); return; }
      } else {
        timeRef.current = next;
        setTime(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, loop, speed, shown.duration]);

  const seek = useCallback((t: number) => {
    const v = Math.max(0, Math.min(shown.duration, t));
    timeRef.current = v;
    setTime(v);
  }, [shown.duration]);
  const togglePlay = useCallback(() => {
    if (!playing && timeRef.current >= shown.duration - 20) seek(0);
    setPlaying(p => !p);
  }, [playing, shown.duration, seek]);
  const step = (frames: number) => { setPlaying(false); seek(timeRef.current + (frames * 1000) / fps); };

  // ---------- layer actions ----------
  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    edit(p => removeLayer(p, selectedId));
    setSelectedId(null);
  }, [selectedId, edit]);
  const duplicateSelected = useCallback(() => {
    if (!selectedId) return;
    const r = duplicateLayer(project, selectedId);
    dispatch({ type: 'replace', project: r.project, record: true });
    if (r.newId) setSelectedId(r.newId);
  }, [selectedId, project]);
  const splitSelected = useCallback(() => {
    if (!selectedId) return;
    const r = splitLayer(project, selectedId, timeRef.current);
    if (r.newId) { dispatch({ type: 'replace', project: r.project, record: true }); setSelectedId(r.newId); }
  }, [selectedId, project]);
  const toggle = useCallback((id: string, key: 'visible' | 'locked') => edit(p => {
    const l = p.layers.find(x => x.id === id);
    if (!l) return p;
    return updateLayer(p, id, key === 'visible' ? { visible: l.visible === false } : { locked: !l.locked });
  }), [edit]);
  const add = useCallback((layer: Layer) => { edit(p => addLayer(p, layer)); setSelectedId(layer.id); }, [edit]);

  // ---------- AI ----------
  const autoApply = useRef(Boolean(initialPrompt));
  const onAIProject = useCallback((generated: Project) => {
    if (autoApply.current) {
      autoApply.current = false;
      dispatch({ type: 'replace', project: withRepoLogo(generated), record: true });
    } else {
      setAiVariant(generated);
    }
    setSelectedId(null);
    seek(0);
    setPlaying(true);
  }, [seek]);
  const onAIOperations = useCallback((ops: ProjectOperation[]) =>
    dispatch({ type: 'replace', project: syncSpec(applyOperations(project, ops)), record: true }), [project]);
  // "Change this icon to a coffee cup": swap the design's icon (all icon instances) when an icon is selected.
  const onIconRequest = useCallback((text: string): boolean => {
    const sel = project.layers.find(l => l.id === selectedId);
    const parsed = project.spec ? SplashSpecSchema.safeParse(project.spec) : null;
    const s = parsed?.success ? parsed.data : null;
    if (!sel || sel.type !== 'image' || !s || !/icon|mark|object|logo/i.test(sel.name)) return false;
    const words = text.toLowerCase().replace(/[^a-z0-9 -]/g, ' ');
    const match = ICON_NAMES.find(n => words.includes(n.replace(/-/g, ' ')) || words.split(' ').includes(n.split('-')[0]));
    if (!match) return false;
    const built = buildProjectFromSpec({ ...s, icon: match });
    dispatch({ type: 'replace', project: { ...built, id: project.id, name: project.name }, record: true });
    return true;
  }, [project, selectedId]);

  // ---------- design (rebuild from spec) ----------
  const spec = useCallback((): SplashSpec | null => {
    const r = project.spec ? SplashSpecSchema.safeParse(project.spec) : null;
    return r?.success ? r.data : null;
  }, [project.spec]);
  const [showProjectSettings, setShowProjectSettings] = useState(false);
  const applyDesign = useCallback((next: SplashSpec, final: boolean) => {
    const current = spec();
    if (!current) return;
    // Warn once if hand-made layer edits would be replaced by the rebuilt design.
    const pristine = JSON.stringify(buildProjectFromSpec(current).layers) === JSON.stringify(project.layers);
    if (!pristine && !window.confirm('Changing the design rebuilds the splash and replaces your manual layer edits. Continue?')) return;
    const built = buildProjectFromSpec(next);
    setSelectedId(null);
    edit(p => ({ ...built, id: p.id, name: p.name, createdAt: p.createdAt, updatedAt: new Date().toISOString() }), final);
  }, [spec, project.layers, edit]);

  // ---------- save ----------
  const save = useCallback(() => {
    try {
      localStorage.setItem(`project-${project.id}`, JSON.stringify({ ...project, updatedAt: new Date().toISOString() }));
      setSaved(true);
      setTimeout(() => setSaved(false), 2800);
    } catch (e) {
      alert(`Could not save: ${(e as Error).message}`);
    }
  }, [project]);

  // ---------- keyboard shortcuts ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      // Keys pressed inside a dialog (export, import, preview) belong to that dialog.
      if (el?.closest?.('[role="dialog"]')) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); togglePlay(); }
      else if (mod && k === 'z') { e.preventDefault(); dispatch({ type: e.shiftKey ? 'redo' : 'undo' }); }
      else if (mod && k === 'y') { e.preventDefault(); dispatch({ type: 'redo' }); }
      else if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); }
      else if (mod && k === 's') { e.preventDefault(); save(); }
      else if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSelected(); }
      else if (k === 's') splitSelected();
      else if (k === 'l') setLoop(v => !v);
      else if (k === 'escape') setSelectedId(null);
      else if (k === 'home') seek(0);
      else if (k === 'end') seek(shown.duration);
      else if (k.startsWith('arrow') && selectedId) {
        // Nudge the selected layer: 1 px, or 10 px with Shift.
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0;
        const dy = k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0;
        edit(p => {
          const l = p.layers.find(x => x.id === selectedId);
          return l && !l.locked ? updateLayer(p, selectedId, { position: { x: l.position.x + dx, y: l.position.y + dy } }) : p;
        });
      }
      else if (k === 'arrowleft' || k === 'arrowright' || k === ',' || k === '.') {
        // Frame stepping (arrows when nothing is selected; , and . always).
        e.preventDefault();
        setPlaying(false);
        const dir = k === 'arrowleft' || k === ',' ? -1 : 1;
        seek(timeRef.current + dir * (e.shiftKey ? 10 : 1) * (1000 / fps));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, duplicateSelected, deleteSelected, splitSelected, save, seek, shown.duration, fps, selectedId, edit]);

  // ---------- import a saved project (.json) ----------
  const importProject = useCallback(async (file: File) => {
    try {
      const parsed = ProjectSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) throw new Error('This file is not a RippleOne project.');
      dispatch({ type: 'replace', project: parsed.data as unknown as Project, record: true });
      setSelectedId(null);
      seek(0);
    } catch (e) {
      alert(`Could not import: ${(e as Error).message}`);
    }
  }, [seek]);

  // A design from Figma / Canva / SVG / PNG: replace the design (undoable) or add its layers.
  const importLayers = useCallback((layers: Layer[], background: Background | undefined, mode: ImportMode, name: string) => {
    if (mode === 'replace') {
      dispatch({ type: 'replace', record: true, project: {
        ...project, name: name || project.name, spec: undefined, camera: undefined,
        background: background ?? project.background,
        layers: layers.map((l, i) => ({ ...l, zIndex: i })),
      } });
    } else {
      edit(p => layers.reduce((acc, l) => addLayer(acc, l), p));
    }
    setSelectedId(null);
    setTab('layers');
    seek(0);
    setPlaying(true);
  }, [project, edit, seek]);

  return (
    <DesignColoursContext.Provider value={designColours}>
    <div className="st" data-sheet={sheet}>
      {/* ---------- toolbar ---------- */}
      <header className="st-top">
        <Link href="/" className="st-btn ghost" title="Home"><ChevronLeft size={16} /> <span className="st-lbl">Home</span></Link>
        <div className="st-sep st-desk" />
        <input className="st-title" value={project.name} aria-label="Project name"
          onChange={e => { const name = e.target.value; edit(p => ({ ...p, name }), false); }}
          onBlur={() => edit(p => p, true)} />
        <button className="st-btn ghost icon" onClick={() => dispatch({ type: 'undo' })} disabled={!state.past.length} title="Undo (Ctrl/⌘ Z)"><Undo2 size={16} /></button>
        <button className="st-btn ghost icon" onClick={() => dispatch({ type: 'redo' })} disabled={!state.future.length} title="Redo (Ctrl/⌘ ⇧ Z)"><Redo2 size={16} /></button>
        <div className="grow" />
        <span className="st-desk" style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{project.canvas.width}×{project.canvas.height} · {fps} fps · {(project.duration / 1000).toFixed(1)}s</span>
        <button className="st-btn" onClick={() => { setPlaying(false); setImporting(true); }} aria-label="Import Figma, Canva, SVG, PNG or a project file"><Upload size={15} /> <span className="st-lbl">Import</span>{' '}<span className="st-tag st-desk st-tag-flip"><span className="st-flip"><b>Figma</b><b data-w="Canva" aria-hidden="true" /><b data-w="Figma" aria-hidden="true" /></span></span></button>
        <button className="st-btn" onClick={save} title="Save (Ctrl/⌘ S)">{saved ? <Check size={15} /> : <Save size={15} />} <span className="st-lbl">{saved ? 'Saved' : 'Save'}</span></button>
        <button className="st-btn primary" onClick={() => { setPlaying(false); setExporting(true); }}><Download size={15} /> Export</button>
      </header>
      {saved && (
        <div className="st-toast" role="status"><Check size={15} /><span>Saved in this browser. Find it any time in <Link href="/dashboard">Projects</Link>.</span></div>
      )}

      {/* ---------- left: layers / elements / AI ---------- */}
      <aside className="st-left">
        <div className="st-tabs">
          <button className={`st-tab${tab === 'layers' ? ' on' : ''}`} onClick={() => setTab('layers')}><LayersIcon size={14} /> Layers</button>
          <button className={`st-tab${tab === 'elements' ? ' on' : ''}`} onClick={() => setTab('elements')}><Plus size={14} /> Elements</button>
          <button className={`st-tab${tab === 'ai' ? ' on' : ''}`} onClick={() => setTab('ai')}><Sparkles size={14} /> AI</button>
        </div>
        {tab === 'layers' && <LayersPanel project={project} selectedId={selectedId} onSelect={setSelectedId} onToggle={toggle}
          onMove={(id, dir) => edit(p => moveLayerZ(p, id, dir))} />}
        {tab === 'elements' && <ElementsPanel project={project} time={time} onAdd={add} />}
        {/* Kept mounted (hidden) so an in-flight AI request and its prompt survive tab switches. */}
        <div className="st-scroll" style={{ display: tab === 'ai' ? 'block' : 'none' }}>
          <AIPanel project={project} onOperations={onAIOperations} onProject={onAIProject} initialPrompt={initialPrompt}
            selectedLayer={selected} onUndo={() => dispatch({ type: 'undo' })} onIconRequest={onIconRequest} onDesigning={setDesigning} />
        </div>
      </aside>

      {/* ---------- stage + transport ---------- */}
      <main className="st-stage">
        {aiVariant && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: '#EEF3F8', borderBottom: '1px solid var(--line)', fontSize: 12.5 }}>
            <Sparkles size={14} color="#0A84FF" /> <b>AI preview</b> — not applied yet.
            <div style={{ flex: 1 }} />
            <button className="st-btn" onClick={() => setAiVariant(null)}>Discard</button>
            <button className="st-btn primary" onClick={() => { dispatch({ type: 'replace', project: aiVariant, record: true }); setAiVariant(null); }}>Apply</button>
          </div>
        )}
        <ContextBar
          layer={aiVariant ? null : selected}
          onChange={(changes, final) => { if (selectedId) edit(p => updateLayer(p, selectedId, changes), final); }}
          onDuplicate={duplicateSelected}
          onDelete={deleteSelected}
        />
        <StageView
          project={shown}
          time={time}
          selectedId={aiVariant ? null : selectedId}
          onSelect={id => { if (!aiVariant) setSelectedId(id); }}
          onTransform={(id, change, final) => edit(p => updateLayer(p, id, { ...change }), final)}
          onText={(id, content) => edit(p => updateLayer(p, id, { props: { content } } as Partial<Layer>))}
          zoom={zoom}
          interactive={interactive}
          guides={guides}
        />
        {designing && <DesigningOverlay />}
        <div className="st-transport">
          <button className="st-btn ghost icon" onClick={() => seek(0)} title="Go to start (Home)"><SkipBack size={15} /></button>
          <button className="st-btn ghost icon st-desk" onClick={() => step(-1)} title="Previous frame (←)"><StepBack size={15} /></button>
          <button className="st-btn primary icon" onClick={togglePlay} title="Play / pause (Space)" style={{ width: 36, borderRadius: 18 }}>
            {playing ? <Pause size={15} /> : <Play size={15} style={{ marginLeft: 2 }} />}
          </button>
          <button className="st-btn ghost icon st-desk" onClick={() => step(1)} title="Next frame (→)"><StepForward size={15} /></button>
          <button className="st-btn ghost icon st-desk" onClick={() => seek(shown.duration)} title="Go to end (End)"><SkipForward size={15} /></button>
          <span className="st-time">{timecode(time, fps)} / {timecode(shown.duration, fps)}</span>
          <button className={`st-btn ghost icon${loop ? ' on' : ''}`} onClick={() => setLoop(v => !v)} title="Loop (L)"><Repeat size={15} /></button>
          <button className="st-btn ghost icon" onClick={() => { setPlaying(false); setFullPreview(true); }} title="Full-screen preview" aria-label="Full-screen preview"><Maximize2 size={15} /></button>
          <select className="st-select st-desk" value={speed} onChange={e => setSpeed(Number(e.target.value))} aria-label="Playback speed">
            <option value={0.25}>0.25×</option><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
          </select>
          <div style={{ flex: 1 }} />
          <button className={`st-btn ghost st-desk${interactive ? ' on' : ''}`} onClick={() => setInteractive(v => !v)} title="Preview parallax: move the mouse over the canvas">
            <Hand size={14} /> Interactive
          </button>
          <button className={`st-btn ghost icon st-desk${guides ? ' on' : ''}`} onClick={() => setGuides(v => !v)} title="Safe-area guides"><Grid3x3 size={15} /></button>
          <select className="st-select st-desk" value={String(zoom)} onChange={e => setZoom(e.target.value === 'fit' ? 'fit' : Number(e.target.value))} aria-label="Zoom">
            <option value="fit">Fit</option><option value="0.25">25%</option><option value="0.5">50%</option><option value="1">100%</option>
          </select>
        </div>
      </main>

      {/* ---------- inspector ---------- */}
      <aside className="st-right">
        {!selected && spec() && (
          <>
            <DesignPanel spec={spec()!} onChange={applyDesign} />
            <button className="st-btn ghost" style={{ margin: '8px 10px', justifyContent: 'flex-start' }} onClick={() => setShowProjectSettings(v => !v)}>
              {showProjectSettings ? '▾' : '▸'} Project settings
            </button>
          </>
        )}
        {(selected || !spec() || showProjectSettings) && <Inspector
          project={project}
          layer={selected}
          onLayer={(changes, final) => { if (selectedId) edit(p => updateLayer(p, selectedId, changes), final); }}
          onProject={(changes, final) => edit(p => ({ ...p, ...changes }), final)}
          onDuration={(d, final) => edit(p => setDuration(p, d), final)}
        />}
      </aside>

      {/* ---------- timeline ---------- */}
      <TimelinePanel
        project={shown}
        time={time}
        selectedId={selectedId}
        onSelect={id => { if (!aiVariant) setSelectedId(id); }}
        onSeek={t => { setPlaying(false); seek(t); }}
        onClip={(id, timing, final) => edit(p => {
          const l = p.layers.find(x => x.id === id);
          return l ? updateLayer(p, id, { timeline: { ...l.timeline, ...timing } }) : p;
        }, final)}
        onToggle={toggle}
        onDuration={(d, final) => edit(p => setDuration(p, d), final)}
        playing={playing}
        onSplit={splitSelected}
        onDuplicate={duplicateSelected}
        onDelete={deleteSelected}
      />

      {/* ---------- phone tab bar (hidden on laptops) ---------- */}
      <nav className="st-mtabs" aria-label="Editor panels">
        <button className={sheet === 'timeline' ? 'on' : ''} onClick={() => setSheet('timeline')}><GanttChart size={19} />Timeline</button>
        <button className={sheet === 'design' ? 'on' : ''} onClick={() => setSheet('design')}>
          {selected ? <SlidersHorizontal size={19} /> : <Palette size={19} />}{selected ? 'Edit' : 'Design'}
        </button>
        <button className={sheet === 'left' && tab === 'ai' ? 'on' : ''} onClick={() => openLeft('ai')}><Sparkles size={19} />AI</button>
        <button className={sheet === 'left' && tab === 'layers' ? 'on' : ''} onClick={() => openLeft('layers')}><LayersIcon size={19} />Layers</button>
        <button className={sheet === 'left' && tab === 'elements' ? 'on' : ''} onClick={() => openLeft('elements')}><Plus size={19} />Add</button>
      </nav>

      {/* Export what is on screen — including an AI preview that hasn't been applied yet. */}
      {fullPreview && <FullscreenPreview project={shown} onClose={closeFull} />}
      {importing && <ImportDialog project={project} onClose={() => setImporting(false)} onProjectFile={importProject} onLayers={importLayers} />}
      {exporting && <ExportDialog project={shown} time={time} onClose={() => setExporting(false)} />}
    </div>
    </DesignColoursContext.Provider>
  );
}

const DESIGN_STEPS = ['Reading your brief', 'Choosing colours and fonts', 'Placing your logo and title', 'Animating the entrance'];

/** Shown over the stage while the AI designs a new splash, so the wait never feels stuck. */
function DesigningOverlay() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep(s => Math.min(s + 1, DESIGN_STEPS.length - 1)), 1500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="st-designing" role="status" aria-live="polite">
      <div className="st-designing-card">
        <Sparkles size={18} className="st-designing-icon" />
        <b>Designing your splash…</b>
        <span>{DESIGN_STEPS[step]}</span>
        <i className="st-designing-bar"><i /></i>
      </div>
    </div>
  );
}
