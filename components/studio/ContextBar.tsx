'use client';

import { Bold, Copy, Lock, MousePointerClick, Trash2, Unlock } from 'lucide-react';
import type { AnimationType, Layer, ShapeLayer, TextLayer } from '@/types/project';
import { useState } from 'react';
import { FONTS } from './Inspector';

/** Font size box: keeps what you type until Enter/blur, so partial numbers ("6" on the way to "60") aren't rejected. */
function SizeInput({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Math.round(Number(draft));
    setDraft(null);
    if (Number.isFinite(v)) onCommit(Math.max(8, Math.min(600, v)));
  };
  return (
    <input className="st-select" aria-label="Font size" inputMode="numeric" style={{ width: 64 }}
      value={draft ?? String(Math.round(value))}
      onChange={e => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onCommit(Math.max(8, Math.min(600, Math.round(value) + (e.key === 'ArrowUp' ? 2 : -2)))); }
      }} />
  );
}

const IN: AnimationType[] = ['none', 'pop', 'rise', 'blurIn', 'fade', 'wipe', 'stamp', 'zoomDepth', 'flip', 'drop', 'typewriter', 'slideUp', 'expand'];
const toHex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#000000');

interface Props {
  layer: Layer | null;
  onChange: (changes: Partial<Layer> & Record<string, unknown>, final: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

/** Canva-style contextual toolbar: the few controls that matter for the selected element. */
export function ContextBar({ layer, onChange, onDuplicate, onDelete }: Props) {
  if (!layer) {
    return (
      <div className="st-ctx muted">
        <MousePointerClick size={15} /> Click an element to edit it · double-click text to retype · use <b>Design</b> on the right for colours, font and motion
      </div>
    );
  }
  const props = (c: Record<string, unknown>, final = true) => onChange({ props: c } as unknown as Partial<Layer>, final);
  const anim = layer.animation ?? {};

  return (
    <div className="st-ctx">
      <span className="st-ctx-name" title={layer.name}>{layer.name}</span>
      <div className="st-sep" />

      {layer.type === 'text' && (() => {
        const p = (layer as TextLayer).props;
        const known = FONTS.some(f => f.value === p.fontFamily);
        return (
          <>
            <select className="st-select" aria-label="Font" value={p.fontFamily} onChange={e => props({ fontFamily: e.target.value })} style={{ width: 132 }}>
              {!known && <option value={p.fontFamily}>{p.fontFamily.split(',')[0].replace(/"/g, '')}</option>}
              {FONTS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
            <SizeInput value={p.fontSize} onCommit={v => props({ fontSize: v })} />
            <button className={`st-btn ghost icon${Number(p.fontWeight) >= 700 ? ' on' : ''}`} title="Bold" aria-label="Bold"
              onClick={() => props({ fontWeight: Number(p.fontWeight) >= 700 ? 400 : 800 })}><Bold size={15} /></button>
            <input type="color" className="st-color" aria-label="Text colour" value={toHex(p.color)}
              onChange={e => props({ color: e.target.value.toUpperCase() }, false)} onBlur={e => props({ color: e.target.value.toUpperCase() })} />
          </>
        );
      })()}

      {layer.type === 'shape' && (() => {
        const p = (layer as ShapeLayer).props;
        return (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-text-muted)' }}>
            Fill
            <input type="color" className="st-color" aria-label="Fill colour" value={toHex(p.fill)}
              onChange={e => props({ fill: e.target.value.toUpperCase() }, false)} onBlur={e => props({ fill: e.target.value.toUpperCase() })} />
          </label>
        );
      })()}

      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-text-muted)' }}>
        Animate
        <select className="st-select" aria-label="Entrance animation" value={anim.enter ?? 'none'}
          onChange={e => onChange({ animation: { ...anim, enter: e.target.value as AnimationType } } as unknown as Partial<Layer>, true)}>
          {IN.map(a => <option key={a} value={a}>{a === 'none' ? 'None' : a.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())}</option>)}
        </select>
      </label>

      <div style={{ flex: 1 }} />
      <button className="st-btn ghost icon" title="Duplicate (Ctrl/⌘ D)" aria-label="Duplicate" onClick={onDuplicate}><Copy size={15} /></button>
      <button className="st-btn ghost icon" title={layer.locked ? 'Unlock' : 'Lock'} aria-label={layer.locked ? 'Unlock' : 'Lock'}
        onClick={() => onChange({ locked: !layer.locked }, true)}>{layer.locked ? <Lock size={15} /> : <Unlock size={15} />}</button>
      <button className="st-btn ghost icon" title="Delete (⌫)" aria-label="Delete" onClick={onDelete}><Trash2 size={15} /></button>
    </div>
  );
}
