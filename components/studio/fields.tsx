'use client';

import { useRef, useState, type ReactNode } from 'react';

/**
 * Inspector inputs. Number fields scrub: drag the label left/right to change the
 * value (hold Shift for ×10). `onChange(v, final)` — `final` is true when a drag or
 * an edit is committed, so the studio can record one undo step per gesture.
 */

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="st-sec">
      <h3>{title}{aside}</h3>
      {children}
    </section>
  );
}

export function Row({ children, one }: { children: ReactNode; one?: boolean }) {
  return <div className={`st-row${one ? ' one' : ''}`}>{children}</div>;
}

interface NumberProps {
  label: string;
  value: number;
  onChange: (v: number, final: boolean) => void;
  step?: number;
  min?: number;
  max?: number;
  /** Digits after the decimal point. */
  precision?: number;
  suffix?: string;
}

export function NumberField({ label, value, onChange, step = 1, min = -Infinity, max = Infinity, precision = 0, suffix }: NumberProps) {
  const round = (v: number) => Number(Math.min(max, Math.max(min, v)).toFixed(precision));
  const [draft, setDraft] = useState<string | null>(null);
  const drag = useRef<{ x: number; v: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLLabelElement>) => {
    e.preventDefault();
    drag.current = { x: e.clientX, v: value };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLLabelElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    onChange(round(drag.current.v + dx * step * (e.shiftKey ? 10 : 1)), false);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLLabelElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    drag.current = null;
    if (dx !== 0) onChange(round(value), true);
  };

  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    setDraft(null);
    if (Number.isFinite(v)) onChange(round(v), true);
  };

  return (
    <div className="st-field">
      <label onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} title="Drag to adjust">{label}</label>
      <input
        inputMode="decimal"
        value={draft ?? String(Number(value.toFixed(precision)))}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            setDraft(null);
            onChange(round(value + d), true);
          }
        }}
        aria-label={label}
      />
      {suffix && <span style={{ paddingRight: 8, fontSize: 11, color: 'var(--color-text-muted)' }}>{suffix}</span>}
    </div>
  );
}

export function TextField({ label, value, onChange, area }: { label: string; value: string; onChange: (v: string) => void; area?: boolean }) {
  const [draft, setDraft] = useState(value);
  // Reset the draft when a different value arrives (e.g. another layer selected).
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setDraft(value); }
  const commit = () => { if (draft !== value) onChange(draft); };
  return (
    <div className={`st-field${area ? ' area' : ''}`}>
      {!area && <label>{label}</label>}
      {area ? (
        <textarea value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit} aria-label={label} rows={2} />
      ) : (
        <input value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} aria-label={label} />
      )}
    </div>
  );
}

export function SelectField<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: ReadonlyArray<T | { value: T; label: string }>; onChange: (v: T) => void;
}) {
  return (
    <div className="st-field">
      <label>{label}</label>
      <select value={value} onChange={e => onChange(e.target.value as T)} aria-label={label}>
        {options.map(o => {
          const v = typeof o === 'string' ? o : o.value;
          return <option key={v} value={v}>{typeof o === 'string' ? o : o.label}</option>;
        })}
      </select>
    </div>
  );
}

const toHex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : /^#[0-9a-f]{3}$/i.test(c) ? `#${[...c.slice(1)].map(x => x + x).join('')}` : '#000000');

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string, final: boolean) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="st-field">
      <input type="color" className="st-color" value={toHex(value)}
        onChange={e => onChange(e.target.value, false)}
        onBlur={e => onChange(e.target.value, true)} aria-label={`${label} colour`} />
      <label style={{ cursor: 'default' }}>{label}</label>
      <input value={draft ?? value} onChange={e => setDraft(e.target.value)}
        onBlur={() => { if (draft !== null) { onChange(draft.trim(), true); setDraft(null); } }}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} aria-label={label} />
    </div>
  );
}

export function RangeField({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number, final: boolean) => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, height: 30 }}>
      <span style={{ fontSize: 11, color: 'var(--color-text-muted)', width: 58 }}>{label}</span>
      <input type="range" className="st-range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value), false)}
        onPointerUp={e => onChange(Number((e.target as HTMLInputElement).value), true)}
        onKeyUp={e => onChange(Number((e.target as HTMLInputElement).value), true)} aria-label={label} />
      <span style={{ fontSize: 11.5, width: 34, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{value.toFixed(step < 1 ? 2 : 0)}</span>
    </div>
  );
}
