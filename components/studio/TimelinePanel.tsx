'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, Copy, Eye, EyeOff, Image as ImageIcon, Lock, Repeat, Scissors, Shapes, Sparkles, Trash2, Type, Unlock, ZoomIn, ZoomOut,
} from 'lucide-react';
import type { Layer, Project } from '@/types/project';

const HEAD_WIDE = 196;
const HEAD_PHONE = 104;
// Deep enough for the white clip labels to stay readable (4.5:1+).
export const TYPE_COLOR: Record<string, string> = { text: '#5E5CE6', image: '#0062C4', shape: '#B25800', particle: '#9A3FCC' };
export const TYPE_ICON = { text: Type, image: ImageIcon, shape: Shapes, particle: Sparkles } as const;

interface Props {
  project: Project;
  time: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onSeek: (t: number) => void;
  onClip: (id: string, timing: { start: number; duration: number }, final: boolean) => void;
  onToggle: (id: string, key: 'visible' | 'locked') => void;
  /** Drag the end marker to change the total length. */
  onDuration: (duration: number, final: boolean) => void;
  playing: boolean;
  onSplit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

type DragMode = 'move' | 'left' | 'right';

export function TimelinePanel({ project, time, selectedId, onSelect, onSeek, onClip, onToggle, onDuration, playing, onSplit, onDuplicate, onDelete }: Props) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  const [zoom, setZoom] = useState(1);
  const [snapAt, setSnapAt] = useState<number | null>(null);
  // Default "All layers"; "Main" hides locked backdrop / intro / outro layers so the timeline shows what people edit.
  const [showAll, setShowAll] = useState(true);
  const drag = useRef<{ id: string; mode: DragMode; x: number; start: number; duration: number; moved: boolean } | null>(null);
  const scrubbing = useRef(false);
  // Repeated locked pieces (e.g. 6 × "Intro Shutter") collapse into one row; click to expand.
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const toggleGroup = (name: string) => setOpenGroups(prev => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });
  // Laptop: drag the top edge to make the timeline taller/shorter. Default scales with the screen.
  const [height, setHeight] = useState(290);
  const sized = useRef(false);
  const [bodyH, setBodyH] = useState(0);
  useEffect(() => {
    if (sized.current) return;
    sized.current = true;
    const h = Math.round(Math.max(240, Math.min(420, window.innerHeight * 0.36)));
    if (h !== 290) requestAnimationFrame(() => setHeight(h));
  }, []);
  const resize = useRef<{ y: number; h: number } | null>(null);

  // Keep the selected layer's track in view (layers can be picked on the canvas or in the Layers panel).
  useEffect(() => {
    if (!selectedId) return;
    const el = bodyRef.current?.querySelector(`[data-clip-id="${selectedId}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedId]);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { setWidth(el.clientWidth); setBodyH(el.clientHeight); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const D = project.duration;
  // Narrow track names on phones so the clips get most of the width.
  const HEAD = width < 560 ? HEAD_PHONE : HEAD_WIDE;
  // While the end marker is dragged, keep the scale fixed so the marker tracks the mouse.
  const endDrag = useRef<{ x: number; d: number; pps: number } | null>(null);
  const [frozenPps, setFrozenPps] = useState<number | null>(null);
  const basePps = Math.max(40, ((width - HEAD - 32) / (D / 1000)) * zoom); // pixels per second
  const pps = frozenPps ?? basePps;

  // Ctrl/⌘ + wheel zooms the timeline (non-passive listener so the page doesn't zoom).
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom(z => Math.max(1, Math.min(8, z * (e.deltaY < 0 ? 1.15 : 1 / 1.15))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Follow the playhead while playing.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || !playing) return;
    const x = HEAD + (time / 1000) * pps;
    if (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft + HEAD) el.scrollLeft = Math.max(0, x - HEAD - 40);
  }, [time, playing, pps, HEAD]);

  const laneW = (D / 1000) * pps + 32;
  const tracks = useMemo(() => [...project.layers]
    .filter(l => showAll || !l.locked || l.id === selectedId)
    .sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0)), [project.layers, showAll, selectedId]);
  const hidden = project.layers.length - tracks.length;
  type Row = { kind: 'layer'; layer: Layer } | { kind: 'group'; name: string; layers: Layer[] };
  const rows = useMemo<Row[]>(() => {
    const byName = new Map<string, Layer[]>();
    for (const l of tracks) if (l.locked) byName.set(l.name, [...(byName.get(l.name) ?? []), l]);
    const out: Row[] = [];
    const done = new Set<string>();
    for (const l of tracks) {
      const same = l.locked ? byName.get(l.name)! : null;
      const grouped = same && same.length > 1 && !openGroups.has(l.name) && !same.some(x => x.id === selectedId);
      if (!grouped) { out.push({ kind: 'layer', layer: l }); continue; }
      if (done.has(l.name)) continue;
      done.add(l.name);
      out.push({ kind: 'group', name: l.name, layers: same });
    }
    return out;
  }, [tracks, openGroups, selectedId]);
  // Shrink rows (28px → 20px) so all tracks fit when there's room; below that, scroll.
  const rowH = bodyH > 0 ? Math.max(20, Math.min(28, Math.floor((bodyH - 27) / Math.max(1, rows.length)))) : 28;
  const groupNames = useMemo(() => {
    const count = new Map<string, number>();
    for (const l of tracks) if (l.locked) count.set(l.name, (count.get(l.name) ?? 0) + 1);
    return new Set([...count].filter(([, n]) => n > 1).map(([n]) => n));
  }, [tracks]);
  const selected = project.layers.find(l => l.id === selectedId);

  // Ruler ticks: finer as you zoom in.
  const [minor, major] = pps >= 360 ? [100, 500] : pps >= 160 ? [250, 1000] : [500, 1000];
  const ticks: number[] = [];
  for (let t = 0; t <= D; t += minor) ticks.push(t);

  const msFromX = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(D, ((clientX - r.left) / pps) * 1000));
  };

  // ---- clip dragging with snapping ----
  const snapPoints = (exclude: string) => {
    const pts = [0, D, time];
    for (const l of project.layers) if (l.id !== exclude) pts.push(l.timeline.start, l.timeline.start + l.timeline.duration);
    return pts;
  };
  const snap = (v: number, pts: number[]) => {
    const tol = (8 / pps) * 1000;
    let best: number | null = null;
    for (const p of pts) if (Math.abs(p - v) <= tol && (best === null || Math.abs(p - v) < Math.abs(best - v))) best = p;
    return best;
  };
  const compute = (e: React.PointerEvent) => {
    const d = drag.current!;
    const dms = ((e.clientX - d.x) / pps) * 1000;
    const pts = snapPoints(d.id);
    let start = d.start, duration = d.duration, line: number | null = null;
    if (d.mode === 'move') {
      start = Math.max(0, Math.min(D - d.duration, d.start + dms));
      const s1 = snap(start, pts), s2 = snap(start + d.duration, pts);
      if (s1 !== null) { start = s1; line = s1; } else if (s2 !== null) { start = s2 - d.duration; line = s2; }
    } else if (d.mode === 'left') {
      const end = d.start + d.duration;
      start = Math.max(0, Math.min(end - 100, d.start + dms));
      const s = snap(start, pts);
      if (s !== null && s < end - 100) { start = s; line = s; }
      duration = end - start;
    } else {
      let end = Math.max(d.start + 100, Math.min(D, d.start + d.duration + dms));
      const s = snap(end, pts);
      if (s !== null && s > d.start + 100) { end = s; line = s; }
      duration = end - d.start;
    }
    return { start: Math.round(start), duration: Math.round(duration), line };
  };
  const down = (e: React.PointerEvent, layer: Layer, mode: DragMode) => {
    e.stopPropagation();
    // On touch screens the first tap only selects, so swiping across clips still scrolls the timeline.
    const wasSelected = layer.id === selectedId;
    onSelect(layer.id);
    if (layer.locked) return;
    if (e.pointerType === 'touch' && !wasSelected) return;
    drag.current = { id: layer.id, mode, x: e.clientX, start: layer.timeline.start, duration: layer.timeline.duration, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return;
    if (!drag.current.moved && Math.abs(e.clientX - drag.current.x) < 3) return;
    drag.current.moved = true;
    const r = compute(e);
    setSnapAt(r.line);
    onClip(drag.current.id, { start: r.start, duration: r.duration }, false);
  };
  const cancelDrag = () => { drag.current = null; setSnapAt(null); };
  // compute() reads drag.current, so clear it only after the final calculation.
  const upWithState = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved) { drag.current = null; return; }
    const r = compute(e);
    drag.current = null;
    setSnapAt(null);
    onClip(d.id, { start: r.start, duration: r.duration }, true);
  };

  return (
    <div className="st-tl" style={{ height }}>
      <div className="st-tl-resize" title="Drag to resize the timeline" aria-hidden
        onPointerDown={e => { resize.current = { y: e.clientY, h: height }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={e => {
          const r = resize.current;
          if (!r) return;
          setHeight(Math.round(Math.max(160, Math.min(window.innerHeight - 260, r.h + (r.y - e.clientY)))));
        }}
        onPointerUp={() => { resize.current = null; }}
      />
      <div className="st-tl-bar">
        <button className="st-btn ghost" onClick={onSplit} disabled={!selected} title="Split at playhead (S)"><Scissors size={14} /> <span className="st-lbl">Split</span></button>
        <button className="st-btn ghost" onClick={onDuplicate} disabled={!selected} title="Duplicate (Ctrl/⌘ D)"><Copy size={14} /> <span className="st-lbl">Duplicate</span></button>
        <button className="st-btn ghost" onClick={onDelete} disabled={!selected} title="Delete (⌫)"><Trash2 size={14} /> <span className="st-lbl">Delete</span></button>
        <div className="grow" style={{ flex: 1 }} />
        <div className="st-seg" role="group" aria-label="Tracks shown">
          <button className={!showAll ? 'on' : ''} onClick={() => setShowAll(false)} aria-pressed={!showAll}>Main</button>
          <button className={showAll ? 'on' : ''} onClick={() => setShowAll(true)} aria-pressed={showAll}>All layers</button>
        </div>
        <span className="st-desk" style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>{tracks.length} tracks{hidden ? ` · ${hidden} background hidden` : ''}</span>
        <div className="st-sep st-desk" />
        <button className="st-btn ghost icon" onClick={() => setZoom(z => Math.max(1, z / 1.5))} title="Zoom out"><ZoomOut size={15} /></button>
        <input type="range" className="st-range st-desk" style={{ width: 110 }} min={1} max={8} step={0.1} value={zoom}
          onChange={e => setZoom(Number(e.target.value))} aria-label="Timeline zoom" />
        <button className="st-btn ghost icon" onClick={() => setZoom(z => Math.min(8, z * 1.5))} title="Zoom in"><ZoomIn size={15} /></button>
        <button className="st-btn ghost st-desk" onClick={() => setZoom(1)}>Fit</button>
      </div>

      <div className="st-tl-body" ref={bodyRef} tabIndex={0} role="region" aria-label="Timeline tracks" style={{ ['--row-h' as string]: `${rowH}px` }}>
        <div style={{ width: HEAD + laneW, position: 'relative', minHeight: '100%' }}>
          <div className="st-ruler">
            <div className="corner" style={{ width: HEAD }} />
            <div
              className="ticks"
              style={{ width: laneW }}
              onPointerDown={e => { scrubbing.current = true; e.currentTarget.setPointerCapture(e.pointerId); onSeek(msFromX(e.clientX, e.currentTarget)); }}
              onPointerMove={e => { if (scrubbing.current) onSeek(msFromX(e.clientX, e.currentTarget)); }}
              onPointerUp={() => { scrubbing.current = false; }}
              onPointerCancel={() => { scrubbing.current = false; }}
            >
              {ticks.map(t => (
                <div key={t} className={`st-tick${t % major === 0 ? ' major' : ''}`} style={{ left: (t / 1000) * pps }}>
                  {t % major === 0 && <span>{(t / 1000).toFixed(major < 1000 ? 1 : 0)}s</span>}
                </div>
              ))}
            </div>
          </div>

          {rows.map(row => {
            if (row.kind === 'group') {
              const { name, layers } = row;
              const first = layers[0];
              const Icon = TYPE_ICON[first.type as keyof typeof TYPE_ICON] ?? Shapes;
              const color = TYPE_COLOR[first.type] ?? '#8E8E93';
              const gStart = Math.min(...layers.map(l => l.timeline.start));
              const gEnd = Math.max(...layers.map(l => l.timeline.start + l.timeline.duration));
              return (
                <div key={`group:${name}`} className="st-track group">
                  <div className="st-thead" style={{ width: HEAD }} onClick={() => toggleGroup(name)} title={`${layers.length} pieces — click to show each one`}>
                    <ChevronRight size={13} className="st-chev" />
                    <Icon size={13} color={color} />
                    <span className="nm">{name}</span>
                    <span className="st-count">×{layers.length}</span>
                  </div>
                  <div className="st-lane" style={{ width: laneW }}>
                    <div className="st-clip grouped" onClick={() => toggleGroup(name)}
                      style={{ left: (gStart / 1000) * pps, width: Math.max(6, ((gEnd - gStart) / 1000) * pps), background: color }}>
                      <span className="lbl">{name} ×{layers.length}</span>
                    </div>
                  </div>
                </div>
              );
            }
            const layer = row.layer;
            const isOpenGroup = groupNames.has(layer.name) && layer.locked;
            const Icon = TYPE_ICON[layer.type as keyof typeof TYPE_ICON] ?? Shapes;
            const color = TYPE_COLOR[layer.type] ?? '#8E8E93';
            const { start, duration } = layer.timeline;
            const enter = Math.min(duration, layer.animation?.enterDuration ?? 0);
            const exit = Math.min(duration - enter, layer.animation?.exitDuration ?? 0);
            const isSel = layer.id === selectedId;
            return (
              <div key={layer.id} className={`st-track${isSel ? ' sel' : ''}`}>
                <div className="st-thead" style={{ width: HEAD }} onClick={() => onSelect(layer.id)}>
                  {isOpenGroup && (
                    <button className="st-chev-btn" title="Collapse" aria-label={`Collapse ${layer.name}`}
                      onClick={e => { e.stopPropagation(); toggleGroup(layer.name); }}><ChevronDown size={13} /></button>
                  )}
                  <Icon size={13} color={color} />
                  <span className="nm" title={layer.name}>{layer.name}</span>
                  <button className="st-btn ghost icon" style={{ width: 22, height: 22 }} title={layer.visible === false ? 'Show' : 'Hide'}
                    onClick={e => { e.stopPropagation(); onToggle(layer.id, 'visible'); }}>
                    {layer.visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
                  </button>
                  <button className="st-btn ghost icon" style={{ width: 22, height: 22 }} title={layer.locked ? 'Unlock' : 'Lock'}
                    onClick={e => { e.stopPropagation(); onToggle(layer.id, 'locked'); }}>
                    {layer.locked ? <Lock size={12} /> : <Unlock size={12} style={{ opacity: 0.35 }} />}
                  </button>
                </div>
                <div className="st-lane" style={{ width: laneW }} onPointerDown={() => onSelect(layer.id)}>
                  <div
                    data-clip-id={layer.id}
                    className={`st-clip${isSel ? ' sel' : ''}${layer.visible === false ? ' off' : ''}`}
                    style={{ left: (start / 1000) * pps, width: Math.max(6, (duration / 1000) * pps), background: color }}
                    onPointerDown={e => down(e, layer, 'move')}
                    onPointerMove={move}
                    onPointerUp={upWithState}
                    onPointerCancel={cancelDrag}
                  >
                    {enter > 0 && <div className="ramp" style={{ left: 0, width: (enter / 1000) * pps, background: 'linear-gradient(90deg, rgba(255,255,255,0.45), rgba(255,255,255,0))' }} />}
                    {exit > 0 && <div className="ramp" style={{ right: 0, width: (exit / 1000) * pps, background: 'linear-gradient(270deg, rgba(0,0,0,0.22), rgba(0,0,0,0))' }} />}
                    <span className="lbl">{layer.animation?.idle && <Repeat size={10} style={{ marginRight: 4, verticalAlign: -1 }} />}{layer.name}</span>
                    <div className="hnd" style={{ left: 0 }} onPointerDown={e => down(e, layer, 'left')} onPointerMove={move} onPointerUp={upWithState} onPointerCancel={cancelDrag} />
                    <div className="hnd" style={{ right: 0 }} onPointerDown={e => down(e, layer, 'right')} onPointerMove={move} onPointerUp={upWithState} onPointerCancel={cancelDrag} />
                  </div>
                </div>
              </div>
            );
          })}

          <div className="st-playhead" style={{ left: HEAD + (time / 1000) * pps }} />
          {/* End of the splash: drag to change the total length */}
          <div className="st-end" style={{ left: HEAD + (D / 1000) * pps }} />
          <div
            className="st-end-handle"
            data-end-handle
            title={`Length ${(D / 1000).toFixed(2)}s — drag to change`}
            style={{ left: HEAD + (D / 1000) * pps - 7 }}
            onPointerDown={e => { e.stopPropagation(); endDrag.current = { x: e.clientX, d: D, pps }; setFrozenPps(pps); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={e => {
              const g = endDrag.current;
              if (!g) return;
              onDuration(Math.round((g.d + ((e.clientX - g.x) / g.pps) * 1000) / 50) * 50, false);
            }}
            onPointerUp={e => {
              const g = endDrag.current;
              endDrag.current = null;
              setFrozenPps(null);
              if (g) onDuration(Math.round((g.d + ((e.clientX - g.x) / g.pps) * 1000) / 50) * 50, true);
            }}
          />
          {snapAt !== null && <div className="st-snap" style={{ left: HEAD + (snapAt / 1000) * pps }} />}
        </div>
      </div>
    </div>
  );
}
