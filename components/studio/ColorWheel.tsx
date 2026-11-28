'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pipette, X } from 'lucide-react';

/**
 * Colour wheel picker for the editor. A small swatch button opens a popover with
 * a hue/saturation wheel, a brightness slider, a hex box, the colours already used
 * in this design and recently picked colours. `onChange(hex, final)` fires live
 * while dragging (final = false) and once when the gesture ends (final = true),
 * so the editor records a single undo step per pick.
 */

/** Colours used in the open design, shown as quick picks. Provided by the editor. */
export const DesignColoursContext = createContext<string[]>([]);

type HSV = { h: number; s: number; v: number };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function hsvToRgb({ h, s, v }: HSV): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}

export function hsvToHex(c: HSV): string {
  return '#' + hsvToRgb(c).map(x => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Any CSS colour we store (#abc, #aabbcc, rgb()/rgba()) → #AABBCC, or null. */
export function toHex6(c: string | undefined): string | null {
  if (!c) return null;
  const s = c.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{8}$/i.test(s)) return s.slice(0, 7).toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + [...s.slice(1)].map(x => x + x).join('')).toUpperCase();
  const m = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (m) return '#' + m.slice(1, 4).map(x => Math.min(255, Number(x)).toString(16).padStart(2, '0')).join('').toUpperCase();
  return null;
}

function hexToHsv(hex: string): HSV {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

// Recently picked colours, shared by every picker in this tab.
let recent: string[] = [];
const remember = (hex: string) => { recent = [hex, ...recent.filter(c => c !== hex)].slice(0, 8); };

const WHEEL = 184;

function Wheel({ hsv, onPick }: { hsv: HSV; onPick: (h: number, s: number, final: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);

  // The wheel is always painted at full brightness so hues stay readable even for dark
  // colours; the slider underneath sets brightness and the knob shows the real colour.
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const N = c.width, R = N / 2;
    const img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = (x + 0.5 - R) / R, dy = (y + 0.5 - R) / R;
        const d = Math.hypot(dx, dy);
        const alpha = clamp01((1 - d) * R);
        if (!alpha) continue;
        const h = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
        const [r, g, b] = hsvToRgb({ h, s: Math.min(1, d), v: 1 });
        const i = (y * N + x) * 4;
        img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = alpha * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, []);

  const pick = (e: React.PointerEvent, final: boolean) => {
    const r = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    const dy = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    onPick((Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, Math.min(1, Math.hypot(dx, dy)), final);
  };

  const rad = hsv.h * Math.PI / 180;
  return (
    <div className="cw-wheel"
      onPointerDown={e => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); pick(e, false); }}
      onPointerMove={e => { if (dragging.current) pick(e, false); }}
      onPointerUp={e => { if (dragging.current) { dragging.current = false; pick(e, true); } }}
      onPointerCancel={() => { dragging.current = false; }}>
      <canvas ref={canvas} width={WHEEL * 2} height={WHEEL * 2} aria-hidden />
      <span className="cw-knob" style={{
        left: `${50 + Math.sin(rad) * hsv.s * 50}%`, top: `${50 - Math.cos(rad) * hsv.s * 50}%`, background: hsvToHex(hsv),
      }} />
    </div>
  );
}

interface PickerProps {
  value: string;
  label: string;
  onChange: (hex: string, final: boolean) => void;
}

export function ColorWheelPicker({ value, label, onChange }: PickerProps) {
  const design = useContext(DesignColoursContext);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; sheet: boolean } | null>(null);
  const hex = toHex6(value);
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(hex ?? '#000000'));
  const [draft, setDraft] = useState<string | null>(null);
  // Follow outside changes (undo, another layer) without losing the hue of greys.
  const [seen, setSeen] = useState(hex);
  if (seen !== hex) { setSeen(hex); if (hex && hex !== hsvToHex(hsv)) setHsv(hexToHsv(hex)); }

  const open = () => {
    if (pos) { setPos(null); return; }
    const r = trigger.current!.getBoundingClientRect();
    const W = 236, H = 400, sheet = window.innerWidth < 560;
    const left = Math.min(window.innerWidth - W - 8, Math.max(8, r.left + r.width / 2 - W / 2));
    const top = r.bottom + 8 + H < window.innerHeight ? r.bottom + 8 : Math.max(8, r.top - 8 - H);
    setPos({ left, top, sheet });
  };

  useEffect(() => {
    if (!pos) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !trigger.current?.contains(t)) setPos(null);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null); };
    const resize = () => setPos(null);
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key);
      window.removeEventListener('resize', resize);
    };
  }, [pos]);

  const emit = (next: HSV, final: boolean) => {
    setHsv(next);
    const out = hsvToHex(next);
    onChange(out, final);
    if (final) remember(out);
  };
  const choose = (c: string) => { const h = toHex6(c); if (h) { setHsv(hexToHsv(h)); onChange(h, true); remember(h); } };

  const eyedrop = async () => {
    const ED = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (!ED) return;
    try { choose((await new ED().open()).sRGBHex); } catch { /* cancelled */ }
  };
  const canDrop = typeof window !== 'undefined' && 'EyeDropper' in window;

  const current = hsvToHex(hsv);
  const quick = [...new Set(design.map(toHex6).filter((c): c is string => !!c))].slice(0, 8);

  return (
    <>
      <button ref={trigger} type="button" className={`cw-trigger${hex ? '' : ' none'}`} onClick={open}
        aria-label={`${label} colour`} aria-expanded={!!pos} title={`${label}: ${hex ?? 'none'}`}
        style={hex ? { background: hex } : undefined} />
      {pos && createPortal(
        <div ref={pop} className={`cw-pop${pos.sheet ? ' sheet' : ''}`} role="dialog" aria-label={`${label} colour`}
          style={pos.sheet ? undefined : { left: pos.left, top: pos.top }}>
          <div className="cw-head">
            <span>{label}</span>
            <button type="button" className="cw-x" onClick={() => setPos(null)} aria-label="Close"><X size={14} /></button>
          </div>
          <Wheel hsv={hsv} onPick={(h, s, final) => emit({ ...hsv, h, s }, final)} />
          <input type="range" className="cw-bright" min={0} max={100} value={Math.round(hsv.v * 100)} aria-label="Brightness"
            style={{ background: `linear-gradient(90deg, #000, ${hsvToHex({ ...hsv, v: 1 })})` }}
            onChange={e => emit({ ...hsv, v: Number(e.target.value) / 100 }, false)}
            onPointerUp={e => emit({ ...hsv, v: Number((e.target as HTMLInputElement).value) / 100 }, true)}
            onKeyUp={e => emit({ ...hsv, v: Number((e.target as HTMLInputElement).value) / 100 }, true)} />
          <div className="cw-row">
            <span className="cw-now" style={{ background: current }} />
            <input className="cw-hex" aria-label="Hex colour" spellCheck={false} value={draft ?? current}
              onChange={e => setDraft(e.target.value)}
              onBlur={() => { if (draft !== null) { const h = toHex6(draft.startsWith('#') ? draft : '#' + draft); setDraft(null); if (h) choose(h); } }}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
            {canDrop && <button type="button" className="cw-drop" onClick={eyedrop} title="Pick a colour from the screen" aria-label="Eyedropper"><Pipette size={14} /></button>}
          </div>
          {quick.length > 0 && <>
            <div className="cw-lbl">In this design</div>
            <div className="cw-swatches">{quick.map(c => <button key={c} type="button" style={{ background: c }} title={c} aria-label={`Use ${c}`} onClick={() => choose(c)} />)}</div>
          </>}
          {recent.length > 0 && <>
            <div className="cw-lbl">Recent</div>
            <div className="cw-swatches">{recent.map(c => <button key={c} type="button" style={{ background: c }} title={c} aria-label={`Use ${c}`} onClick={() => choose(c)} />)}</div>
          </>}
        </div>,
        document.body,
      )}
    </>
  );
}
