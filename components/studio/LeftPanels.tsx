'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Lock, Type } from 'lucide-react';
import type { Layer, Project } from '@/types/project';
import { TYPE_COLOR, TYPE_ICON } from './TimelinePanel';
import { newLayerId } from '@/lib/engine/layer-ops';
import { glyphArt } from '@/lib/graphics/splash-art';
import { object3dArt, extrudedIconArt, type Object3D } from '@/lib/graphics/art3d';
import type { IconName } from '@/lib/graphics/icon-data';

// ---------------- Layers ----------------

export function LayersPanel({ project, selectedId, onSelect, onToggle, onMove }: {
  project: Project;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggle: (id: string, key: 'visible' | 'locked') => void;
  onMove: (id: string, dir: 1 | -1) => void;
}) {
  const list = useMemo(() => [...project.layers].sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0)), [project.layers]);
  return (
    <div className="st-scroll" style={{ paddingTop: 6 }}>
      {list.map(l => {
        const Icon = TYPE_ICON[l.type as keyof typeof TYPE_ICON] ?? Type;
        const color = TYPE_COLOR[l.type] ?? '#8E8E93';
        return (
          <div key={l.id} className={`st-layer${l.id === selectedId ? ' sel' : ''}${l.visible === false ? ' hidden' : ''}`} onClick={() => onSelect(l.id)}>
            <span className="tg" style={{ background: `${color}1A`, color }}><Icon size={13} /></span>
            <span className="nm" title={l.name}>{l.name}</span>
            <button className="ib" title="Bring forward" onClick={e => { e.stopPropagation(); onMove(l.id, 1); }}><ArrowUp size={12} /></button>
            <button className="ib" title="Send backward" onClick={e => { e.stopPropagation(); onMove(l.id, -1); }}><ArrowDown size={12} /></button>
            <button className={`ib${l.locked ? ' keep' : ''}`} title={l.locked ? 'Unlock' : 'Lock'} onClick={e => { e.stopPropagation(); onToggle(l.id, 'locked'); }}>
              <Lock size={12} style={{ opacity: l.locked ? 1 : 0.4 }} />
            </button>
            <button className={`ib${l.visible === false ? ' keep' : ''}`} title={l.visible === false ? 'Show' : 'Hide'} onClick={e => { e.stopPropagation(); onToggle(l.id, 'visible'); }}>
              {l.visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- Elements ----------------

const SWATCHES = ['#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F', '#FF9F0A', '#FFD60A', '#30D158', '#64D2FF', '#1D1D1F', '#FFFFFF'];
const ICONS: IconName[] = ['sparkle', 'star', 'heart', 'zap', 'music', 'camera', 'message-circle', 'shopping-bag', 'wallet', 'credit-card',
  'plane', 'map-pin', 'car', 'bike', 'utensils', 'coffee', 'pizza', 'gamepad-2', 'trophy', 'rocket', 'brain', 'bot', 'code', 'cpu',
  'shield-check', 'lock', 'bell', 'gift', 'ticket', 'leaf', 'flame', 'sun', 'moon', 'globe', 'users', 'book-open'];
const OBJECTS: Object3D[] = ['sphere', 'cube', 'coin', 'torus', 'capsule', 'pyramid', 'planet'];

const base = (name: string, type: Layer['type'], start: number, end: number): Omit<Layer, 'props'> => ({
  id: newLayerId(type), name, type, position: { x: 540, y: 960 },
  timeline: { start, duration: Math.max(300, end - start), easing: 'ease-out' },
  animation: { enter: 'pop', enterDuration: 600, exit: 'expand', exitDuration: 320 },
});

export function ElementsPanel({ project, time, onAdd }: { project: Project; time: number; onAdd: (layer: Layer) => void }) {
  const [color, setColor] = useState('#0A84FF');
  const start = Math.round(Math.max(0, Math.min(time, project.duration - 600)) / 10) * 10;
  const end = project.duration;
  const accent = color === '#FFFFFF' ? '#0A84FF' : color;

  const addText = (content: string, fontSize: number, fontWeight: number) => onAdd({
    ...base(content, 'text', start, end), animation: { enter: 'rise', enterDuration: 700, exit: 'expand', exitDuration: 320 },
    props: { content, fontFamily: 'Outfit, sans-serif', fontSize, fontWeight, color, align: 'center', letterSpacing: 0.02 },
  } as Layer);
  const addShape = (name: string, props: Record<string, unknown>, w: number, h: number) => onAdd({
    ...base(name, 'shape', start, end), size: { width: w, height: h }, props,
  } as unknown as Layer);
  const addImage = (name: string, src: string, w: number, h: number, extra: Partial<Layer> = {}) => onAdd({
    ...base(name, 'image', start, end), size: { width: w, height: h }, props: { src, alt: name, objectFit: 'contain' }, depth: 0.5, ...extra,
  } as Layer);

  return (
    <div className="st-scroll">
      <div className="st-group">
        <h4>Colour</h4>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {SWATCHES.map(c => (
            <button key={c} onClick={() => setColor(c)} title={c} aria-label={`Use ${c}`} className={`swatch${c === color ? ' is-on' : ''}`} style={{ background: c, width: 20, height: 20 }} />
          ))}
          <input type="color" className="st-color" value={color} onChange={e => setColor(e.target.value.toUpperCase())} aria-label="Custom colour" />
        </div>
      </div>

      <div className="st-group">
        <h4>Text</h4>
        <button className="st-wide" onClick={() => addText('Your App', 110, 800)}><b style={{ fontSize: 17 }}>Heading</b></button>
        <button className="st-wide" onClick={() => addText('A short, sharp tagline', 36, 500)}><span>Subtitle</span></button>
        <button className="st-wide" onClick={() => addText('NEW', 26, 700)}><span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em' }}>LABEL</span></button>
      </div>

      <div className="st-group">
        <h4>Shapes</h4>
        <div className="st-grid">
          <button className="st-tile" title="Rounded rectangle" onClick={() => addShape('Rectangle', { variant: 'rect', fill: color, borderRadius: 48 }, 420, 280)}>
            <span style={{ width: 30, height: 22, borderRadius: 6, background: color }} /></button>
          <button className="st-tile" title="Circle" onClick={() => addShape('Circle', { variant: 'circle', fill: color }, 300, 300)}>
            <span style={{ width: 26, height: 26, borderRadius: '50%', background: color }} /></button>
          <button className="st-tile" title="Ring" onClick={() => addShape('Ring', { variant: 'circle', fill: 'transparent', stroke: color, strokeWidth: 14 }, 320, 320)}>
            <span style={{ width: 26, height: 26, borderRadius: '50%', border: `3px solid ${color}` }} /></button>
          <button className="st-tile" title="Pill" onClick={() => addShape('Pill', { variant: 'rect', fill: color, borderRadius: 60 }, 360, 110)}>
            <span style={{ width: 32, height: 12, borderRadius: 6, background: color }} /></button>
        </div>
      </div>

      <div className="st-group">
        <h4>3D objects</h4>
        <div className="st-grid">
          {OBJECTS.map(kind => {
            const src = object3dArt(kind, color, accent);
            const [w, h] = kind === 'planet' ? [600, 450] : kind === 'torus' ? [320, 204] : kind === 'capsule' ? [160, 320] : [280, 280];
            return (
              <button key={kind} className="st-tile" title={`3D ${kind}`} onClick={() => addImage(`3D ${kind}`, src, w, h, {
                animation: { enter: 'zoomDepth', enterDuration: 900, exit: 'expand', exitDuration: 320, idle: kind === 'coin' ? 'spin3d' : 'float', idlePeriod: 3200, idleAmount: kind === 'coin' ? undefined : 12 },
              })}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={kind} />
              </button>
            );
          })}
          <button className="st-tile" title="3D app icon" onClick={() => addImage('3D Icon', extrudedIconArt('sparkle', { from: color, to: accent, fg: '#FFFFFF' }), 360, 380, {
            animation: { enter: 'tumble', enterDuration: 1000, exit: 'expand', exitDuration: 320, idle: 'tilt', idlePeriod: 4200, idleAmount: 8 },
          })}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={extrudedIconArt('sparkle', { from: color, to: accent, fg: '#FFFFFF' })} alt="3D icon" />
          </button>
        </div>
      </div>

      <div className="st-group">
        <h4>Icons</h4>
        <div className="st-grid" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
          {ICONS.map(icon => (
            <button key={icon} className="st-tile" title={icon} onClick={() => addImage(icon, glyphArt(icon, color), 180, 180)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={glyphArt(icon, '#1D1D1F')} alt={icon} />
            </button>
          ))}
        </div>
      </div>

      <div className="st-group" style={{ paddingBottom: 16 }}>
        <h4>Your files</h4>
        <label className="st-wide" style={{ justifyContent: 'center' }}>
          <ImagePlus size={15} /> Upload logo or image
          <input type="file" accept="image/*" hidden onChange={e => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              const img = new Image();
              img.onload = () => {
                const k = Math.min(600 / img.width, 600 / img.height, 1);
                addImage(file.name.replace(/\.[^.]+$/, ''), String(reader.result), Math.round(img.width * k) || 400, Math.round(img.height * k) || 400);
              };
              img.src = String(reader.result);
            };
            reader.readAsDataURL(file);
            e.target.value = '';
          }} />
        </label>
      </div>
    </div>
  );
}
