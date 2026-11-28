'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Project, Layer, TextLayer, ImageLayer, ShapeLayer, ParticleLayer, Position } from '@/types/project';
import { layerFrame, frameStyle, cameraAt } from '@/lib/engine/animate';

export interface TransformChange { position?: Position; scale?: number; rotation?: number }

interface Props {
  project: Project;
  time: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Move / resize / rotate. Live while dragging (final=false), once more on release (final=true). */
  onTransform: (id: string, change: TransformChange, final: boolean) => void;
  /** Commit inline text edits (double-click a text layer). */
  onText: (id: string, content: string) => void;
  zoom: 'fit' | number;
  interactive: boolean;
  guides: boolean;
}

const hash = (n: number) => {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function backgroundCSS(project: Project): string {
  const bg = project.background;
  if (bg.type === 'solid') return bg.color;
  if (bg.type === 'gradient') {
    const stops = bg.stops.map(s => `${s.color} ${s.position}%`).join(', ');
    if (bg.direction === 'radial') return `radial-gradient(circle, ${stops})`;
    const dir = bg.direction === 'to-right' ? 'to right' : bg.direction === 'to-top-right' ? 'to top right' : 'to bottom';
    return `linear-gradient(${dir}, ${stops})`;
  }
  return `url("${bg.src}") center / cover no-repeat`;
}

/** One selection-frame handle (resize corner or rotate knob). */
function Handle({ label, cursor, style, onDown, onMove, onUp }: {
  label: string; cursor: string; style: React.CSSProperties;
  onDown: (e: React.PointerEvent) => void; onMove: (e: React.PointerEvent) => void; onUp: (e: React.PointerEvent) => void;
}) {
  return (
    <div aria-label={label} data-handle={label} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
      style={{ position: 'absolute', width: 12, height: 12, background: '#fff', border: '2px solid #0A84FF', borderRadius: 3,
        cursor, pointerEvents: 'auto', touchAction: 'none', ...style }} />
  );
}

type Gesture =
  | { kind: 'move'; id: string; px: number; py: number; start: Position; moved: boolean }
  | { kind: 'scale'; id: string; cx: number; cy: number; startDist: number; startScale: number }
  | { kind: 'rotate'; id: string; cx: number; cy: number; startAngle: number; startRot: number };

export function StageView({ project, time, selectedId, onSelect, onTransform, onText, zoom, interactive, guides }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 600, h: 600 });
  const [pointer, setPointer] = useState<{ x: number; y: number } | undefined>(undefined);
  const [sel, setSel] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const gesture = useRef<Gesture | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = project.canvas.width, H = project.canvas.height;
  const fit = Math.max(0.05, Math.min((box.w - 64) / W, (box.h - 48) / H));
  const scale = zoom === 'fit' ? fit : zoom;
  const cam = cameraAt(project, time);
  const unit = scale * cam.zoom; // screen px per canvas px (camera zoom included)
  const selectedLayer = project.layers.find(l => l.id === selectedId) ?? null;

  // Measure the selected layer's on-screen box for the selection frame + handles.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const el = selectedId ? canvas?.querySelector<HTMLElement>(`[data-layer-id="${selectedId}"]`) : null;
    if (!canvas || !el) { setSel(null); return; }
    const c = canvas.getBoundingClientRect(), r = el.getBoundingClientRect();
    const next = { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height };
    setSel(prev => (prev && Math.abs(prev.x - next.x) < 0.5 && Math.abs(prev.y - next.y) < 0.5 && Math.abs(prev.w - next.w) < 0.5 && Math.abs(prev.h - next.h) < 0.5 ? prev : next));
  }, [selectedId, time, project, scale, cam.zoom, editing, box, pointer]);

  // ---- gestures ----
  const centreOnScreen = () => {
    const c = canvasRef.current!.getBoundingClientRect();
    return sel ? { x: c.left + sel.x + sel.w / 2, y: c.top + sel.y + sel.h / 2 } : { x: 0, y: 0 };
  };
  const startMove = (e: React.PointerEvent, layer: Layer) => {
    e.stopPropagation();
    onSelect(layer.id);
    if (layer.locked || editing) return;
    gesture.current = { kind: 'move', id: layer.id, px: e.clientX, py: e.clientY, start: { ...layer.position }, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const startScale = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!selectedLayer || selectedLayer.locked) return;
    const c = centreOnScreen();
    gesture.current = { kind: 'scale', id: selectedLayer.id, cx: c.x, cy: c.y, startDist: Math.max(4, Math.hypot(e.clientX - c.x, e.clientY - c.y)), startScale: selectedLayer.scale ?? 1 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const startRotate = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!selectedLayer || selectedLayer.locked) return;
    const c = centreOnScreen();
    gesture.current = { kind: 'rotate', id: selectedLayer.id, cx: c.x, cy: c.y, startAngle: Math.atan2(e.clientY - c.y, e.clientX - c.x), startRot: selectedLayer.rotation ?? 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const apply = (e: React.PointerEvent, final: boolean) => {
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'move') {
      const dx = (e.clientX - g.px) / unit, dy = (e.clientY - g.py) / unit;
      if (!g.moved && Math.hypot(dx, dy) < 2 / unit) return;
      g.moved = true;
      let x = Math.round(g.start.x + dx), y = Math.round(g.start.y + dy);
      if (Math.abs(x - W / 2) < 12) x = W / 2; // snap to centre lines
      if (Math.abs(y - H / 2) < 12) y = H / 2;
      onTransform(g.id, { position: { x, y } }, final);
    } else if (g.kind === 'scale') {
      const d = Math.hypot(e.clientX - g.cx, e.clientY - g.cy);
      const s = Math.max(0.05, Math.min(10, Math.round(g.startScale * (d / g.startDist) * 100) / 100));
      onTransform(g.id, { scale: s }, final);
    } else {
      let deg = g.startRot + ((Math.atan2(e.clientY - g.cy, e.clientX - g.cx) - g.startAngle) * 180) / Math.PI;
      deg = ((deg + 540) % 360) - 180;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      onTransform(g.id, { rotation: Math.round(deg) }, final);
    }
  };
  const onGestureMove = (e: React.PointerEvent) => apply(e, false);
  const onGestureEnd = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (g && (g.kind !== 'move' || g.moved)) apply(e, true);
    gesture.current = null;
  };

  const commitEdit = () => {
    if (editing) onText(editing.id, editing.value);
    setEditing(null);
  };

  const layers = [...project.layers].filter(l => l.visible !== false).sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  const renderLayer = (layer: Layer) => {
    const f = layerFrame(layer, time, interactive ? pointer : undefined);
    if (!f.visible) return null;
    const st = frameStyle(f, scale);
    const base: React.CSSProperties = {
      position: 'absolute', left: layer.position.x * scale, top: layer.position.y * scale,
      ...st, zIndex: layer.zIndex,
      // Locked layers (backdrops, intro panels) let clicks pass through to the content below.
      pointerEvents: layer.locked ? 'none' : undefined,
      cursor: 'move',
      width: layer.size ? layer.size.width * scale : undefined,
      height: layer.size ? layer.size.height * scale : undefined,
    };
    const handlers = {
      'data-layer-id': layer.id,
      onPointerDown: (e: React.PointerEvent) => startMove(e, layer),
      onPointerMove: onGestureMove,
      onPointerUp: onGestureEnd,
    };
    if (layer.type === 'text') {
      const p = (layer as TextLayer).props;
      const isEditing = editing?.id === layer.id;
      return (
        <div key={layer.id} {...handlers}
          onDoubleClick={e => { e.stopPropagation(); if (!layer.locked) setEditing({ id: layer.id, value: p.content }); }}
          style={{
            ...base, fontFamily: p.fontFamily, fontSize: p.fontSize * scale, fontWeight: p.fontWeight, color: p.color,
            textAlign: p.align, whiteSpace: 'nowrap', textShadow: p.textShadow, userSelect: 'none', lineHeight: p.lineHeight ?? 1.2,
            letterSpacing: p.letterSpacing ? `${p.letterSpacing}em` : undefined, opacity: isEditing ? 0 : base.opacity,
          }}>
          {f.chars < 1 ? p.content.slice(0, Math.ceil(p.content.length * f.chars)) : p.content}
        </div>
      );
    }
    if (layer.type === 'image') {
      const p = (layer as ImageLayer).props;
      return (
        <div key={layer.id} {...handlers} style={base}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.src} alt={p.alt || layer.name} draggable={false}
            style={{ width: '100%', height: '100%', objectFit: p.objectFit || 'contain', pointerEvents: 'none' }} />
        </div>
      );
    }
    if (layer.type === 'shape') {
      const p = (layer as ShapeLayer).props;
      return (
        <div key={layer.id} {...handlers} style={{
          ...base,
          background: p.variant === 'line' ? undefined : p.fill,
          borderRadius: p.variant === 'circle' ? '50%' : p.borderRadius ? p.borderRadius * scale : undefined,
          border: p.stroke ? `${Math.max(1, (p.strokeWidth || 1) * scale)}px solid ${p.stroke}` : undefined,
        }} />
      );
    }
    if (layer.type === 'particle') {
      const p = (layer as ParticleLayer).props;
      const drift = time * 0.00004 * (p.speed || 0.4);
      return (
        <div key={layer.id} data-layer-id={layer.id} style={{ ...base, pointerEvents: 'none' }}>
          {Array.from({ length: Math.min(p.count, 30) }, (_, i) => {
            const size = Math.max(1, p.size * scale * (0.5 + hash(i + 1) * 0.8));
            const y = ((hash(i + 101) - drift * (0.5 + hash(i + 7)) + 1) % 1) * 100;
            return <i key={i} style={{ position: 'absolute', left: `${hash(i + 51) * 100}%`, top: `${y}%`, width: size, height: size,
              borderRadius: '50%', background: p.color, opacity: 0.35 + hash(i + 201) * 0.6 }} />;
          })}
        </div>
      );
    }
    return null;
  };

  const editingLayer = editing ? project.layers.find(l => l.id === editing.id) as TextLayer | undefined : undefined;

  return (
    <div
      ref={viewportRef}
      className="st-viewport"
      onPointerDown={() => { if (editing) commitEdit(); onSelect(null); }}
      onPointerMove={e => {
        if (!interactive) return;
        const r = e.currentTarget.getBoundingClientRect();
        setPointer({ x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 });
      }}
      onPointerLeave={() => setPointer(undefined)}
    >
      <div ref={canvasRef} className="st-canvas" style={{ width: W * scale, height: H * scale, background: backgroundCSS(project), margin: 24, borderRadius: 26 * scale * 2.2 }}>
        <div style={{ position: 'absolute', inset: 0, transformOrigin: `${cam.x * scale}px ${cam.y * scale}px`, transform: cam.zoom === 1 ? undefined : `scale(${cam.zoom})` }}>
          {layers.map(renderLayer)}
        </div>

        {guides && (
          <svg className="st-guides" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <rect x="0" y="0" width={W} height="130" fill="rgba(10,132,255,0.08)" />
            <rect x="0" y={H - 110} width={W} height="110" fill="rgba(10,132,255,0.08)" />
            <line x1={W / 2} y1="0" x2={W / 2} y2={H} stroke="rgba(10,132,255,0.5)" strokeDasharray="10 10" strokeWidth="2" />
            <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgba(10,132,255,0.5)" strokeDasharray="10 10" strokeWidth="2" />
            <rect x="60" y="130" width={W - 120} height={H - 240} fill="none" stroke="rgba(10,132,255,0.35)" strokeWidth="2" />
          </svg>
        )}

        {/* Selection frame with resize (corners) and rotate (top) handles */}
        {sel && selectedLayer && !editing && (
          <div className="st-selection" style={{ position: 'absolute', left: sel.x, top: sel.y, width: sel.w, height: sel.h, zIndex: 9998,
            border: `1.5px solid ${selectedLayer.locked ? '#8E8E93' : '#0A84FF'}`, borderRadius: 3, pointerEvents: 'none' }}>
            {!selectedLayer.locked && (
              <>
                <Handle label="resize-nw" cursor="nwse-resize" style={{ left: -7, top: -7 }} onDown={startScale} onMove={onGestureMove} onUp={onGestureEnd} />
                <Handle label="resize-ne" cursor="nesw-resize" style={{ right: -7, top: -7 }} onDown={startScale} onMove={onGestureMove} onUp={onGestureEnd} />
                <Handle label="resize-sw" cursor="nesw-resize" style={{ left: -7, bottom: -7 }} onDown={startScale} onMove={onGestureMove} onUp={onGestureEnd} />
                <Handle label="resize-se" cursor="nwse-resize" style={{ right: -7, bottom: -7 }} onDown={startScale} onMove={onGestureMove} onUp={onGestureEnd} />
                <div style={{ position: 'absolute', left: '50%', top: -26, width: 1.5, height: 20, background: '#0A84FF' }} />
                <Handle label="rotate" cursor="grab" style={{ left: 'calc(50% - 7px)', top: -36, borderRadius: '50%' }} onDown={startRotate} onMove={onGestureMove} onUp={onGestureEnd} />
              </>
            )}
          </div>
        )}

        {/* Inline text editor (double-click a text layer) */}
        {editing && editingLayer && sel && (
          <input
            autoFocus
            aria-label="Edit text"
            value={editing.value}
            onChange={e => setEditing({ id: editing.id, value: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditing(null); e.stopPropagation(); }}
            onBlur={commitEdit}
            onPointerDown={e => e.stopPropagation()}
            style={{
              position: 'absolute', zIndex: 9999, left: sel.x - 8, top: sel.y - 4, minWidth: sel.w + 16, height: sel.h + 8,
              fontFamily: editingLayer.props.fontFamily, fontSize: editingLayer.props.fontSize * unit, fontWeight: editingLayer.props.fontWeight,
              color: editingLayer.props.color, textAlign: 'center', background: 'rgba(255,255,255,0.12)', border: '2px solid #0A84FF',
              borderRadius: 6, outline: 'none', padding: '0 6px',
              letterSpacing: editingLayer.props.letterSpacing ? `${editingLayer.props.letterSpacing}em` : undefined,
            }}
          />
        )}
      </div>
    </div>
  );
}
