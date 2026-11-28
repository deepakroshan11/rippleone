'use client';

import { useEffect, useRef, useState } from 'react';
import type { Project, Layer, TextLayer, ImageLayer, ShapeLayer, ParticleLayer, Position } from '@/types/project';
import { layerFrame, frameStyle, cameraAt } from '@/lib/engine/animate';

interface Props {
  project: Project;
  time: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Live while dragging (final=false), once more on release (final=true). */
  onMove: (id: string, position: Position, final: boolean) => void;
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

export function StageView({ project, time, selectedId, onSelect, onMove, zoom, interactive, guides }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 600, h: 600 });
  const [pointer, setPointer] = useState<{ x: number; y: number } | undefined>(undefined);
  const drag = useRef<{ id: string; px: number; py: number; start: Position; moved: boolean } | null>(null);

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

  const startDrag = (e: React.PointerEvent, layer: Layer) => {
    e.stopPropagation();
    onSelect(layer.id);
    if (layer.locked) return;
    drag.current = { id: layer.id, px: e.clientX, py: e.clientY, start: { ...layer.position }, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.px) / scale, dy = (e.clientY - d.py) / scale;
    if (!d.moved && Math.hypot(dx, dy) < 2) return;
    d.moved = true;
    // Snap to the centre lines within 12 canvas px.
    let x = Math.round(d.start.x + dx), y = Math.round(d.start.y + dy);
    if (Math.abs(x - W / 2) < 12) x = W / 2;
    if (Math.abs(y - H / 2) < 12) y = H / 2;
    onMove(d.id, { x, y }, false);
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved) return;
    const dx = (e.clientX - d.px) / scale, dy = (e.clientY - d.py) / scale;
    let x = Math.round(d.start.x + dx), y = Math.round(d.start.y + dy);
    if (Math.abs(x - W / 2) < 12) x = W / 2;
    if (Math.abs(y - H / 2) < 12) y = H / 2;
    onMove(d.id, { x, y }, true);
  };

  const layers = [...project.layers].filter(l => l.visible !== false).sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  const renderLayer = (layer: Layer) => {
    const f = layerFrame(layer, time, interactive ? pointer : undefined);
    const selected = layer.id === selectedId;
    if (!f.visible) return null;
    const st = frameStyle(f, scale);
    const base: React.CSSProperties = {
      position: 'absolute', left: layer.position.x * scale, top: layer.position.y * scale,
      ...st, zIndex: layer.zIndex,
      outline: selected ? '2px solid #0A84FF' : undefined, outlineOffset: 3,
      cursor: layer.locked ? 'default' : 'move',
      width: layer.size ? layer.size.width * scale : undefined,
      height: layer.size ? layer.size.height * scale : undefined,
    };
    const handlers = {
      'data-layer-id': layer.id,
      onPointerDown: (e: React.PointerEvent) => startDrag(e, layer),
      onPointerMove: moveDrag,
      onPointerUp: endDrag,
    };
    if (layer.type === 'text') {
      const p = (layer as TextLayer).props;
      return (
        <div key={layer.id} {...handlers} style={{
          ...base, fontFamily: p.fontFamily, fontSize: p.fontSize * scale, fontWeight: p.fontWeight, color: p.color,
          textAlign: p.align, whiteSpace: 'nowrap', textShadow: p.textShadow, userSelect: 'none', lineHeight: p.lineHeight ?? 1.2,
          letterSpacing: p.letterSpacing ? `${p.letterSpacing}em` : undefined,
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
        <div key={layer.id} style={{ ...base, pointerEvents: 'none' }}>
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

  return (
    <div
      ref={viewportRef}
      className="st-viewport"
      onPointerDown={() => onSelect(null)}
      onPointerMove={e => {
        if (!interactive) return;
        const r = e.currentTarget.getBoundingClientRect();
        setPointer({ x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 });
      }}
      onPointerLeave={() => setPointer(undefined)}
    >
      <div className="st-canvas" style={{ width: W * scale, height: H * scale, background: backgroundCSS(project), margin: 24, borderRadius: 26 * scale * 2.2 }}>
        {(() => {
          const cam = cameraAt(project, time);
          return (
            <div style={{ position: 'absolute', inset: 0, transformOrigin: `${cam.x * scale}px ${cam.y * scale}px`, transform: cam.zoom === 1 ? undefined : `scale(${cam.zoom})` }}>
              {layers.map(renderLayer)}
            </div>
          );
        })()}
        {guides && (
          <svg className="st-guides" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <rect x="0" y="0" width={W} height="130" fill="rgba(10,132,255,0.08)" />
            <rect x="0" y={H - 110} width={W} height="110" fill="rgba(10,132,255,0.08)" />
            <line x1={W / 2} y1="0" x2={W / 2} y2={H} stroke="rgba(10,132,255,0.5)" strokeDasharray="10 10" strokeWidth="2" />
            <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgba(10,132,255,0.5)" strokeDasharray="10 10" strokeWidth="2" />
            <rect x="60" y="130" width={W - 120} height={H - 240} fill="none" stroke="rgba(10,132,255,0.35)" strokeWidth="2" />
          </svg>
        )}
      </div>
    </div>
  );
}
