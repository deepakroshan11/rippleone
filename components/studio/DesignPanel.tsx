'use client';

import type { SplashSpec } from '@/lib/ai/splash-spec';
import { CAMERAS, LAYOUTS, MOTIONS, OUTROS, TITLE_MOTIONS, TRANSITIONS, TYPOGRAPHY } from '@/lib/ai/splash-spec';
import { paletteVariants } from '@/lib/graphics/palette';
import { ColorField, RangeField, Row, Section, SelectField, TextField } from './fields';

/** Preview font for each typography style (matches the layout engine). */
export const TYPE_PREVIEW: Record<SplashSpec['typography'], { family: string; weight: number; label: string }> = {
  geometric: { family: 'Outfit, sans-serif', weight: 800, label: 'Geometric' },
  clean: { family: 'Inter, sans-serif', weight: 700, label: 'Clean' },
  serif: { family: 'Georgia, serif', weight: 600, label: 'Serif' },
  mono: { family: '"JetBrains Mono", monospace', weight: 500, label: 'Mono' },
  display: { family: 'Syne, sans-serif', weight: 800, label: 'Display' },
  grotesk: { family: '"Space Grotesk", sans-serif', weight: 700, label: 'Grotesk' },
  elegant: { family: '"Playfair Display", serif', weight: 700, label: 'Elegant' },
  rounded: { family: 'Nunito, sans-serif', weight: 900, label: 'Rounded' },
  condensed: { family: '"Bebas Neue", sans-serif', weight: 400, label: 'Condensed' },
};

const nice = (s: string) => s.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());

interface Props {
  spec: SplashSpec;
  /** final=false while dragging a colour/slider, true when committed. */
  onChange: (spec: SplashSpec, final: boolean) => void;
}

export function DesignPanel({ spec, onChange }: Props) {
  const set = (patch: Partial<SplashSpec>, final = true) => onChange({ ...spec, ...patch }, final);
  const setColour = (key: keyof SplashSpec['palette'], v: string, final: boolean) => {
    if (!/^#[0-9a-f]{6}$/i.test(v)) return;
    set({ palette: { ...spec.palette, [key]: v.toUpperCase() } }, final);
  };
  const variants = paletteVariants(spec.palette);

  return (
    <>
      <Section title="Design" aside={<span className="st-badge">{nice(spec.layout)}</span>}>
        <Row one><TextField label="Name" value={spec.appName} onChange={v => v.trim() && set({ appName: v.slice(0, 24) })} /></Row>
        <Row one><TextField label="Tagline" value={spec.tagline ?? ''} onChange={v => set({ tagline: v.slice(0, 48) || undefined })} /></Row>
      </Section>

      <Section title="Colours">
        <div className="st-swatch-row">
          {variants.map((v, i) => (
            <button key={v.name + i} className="st-colorway" title={v.name} aria-label={`${v.name} colourway`}
              onClick={() => set({ palette: v.palette })}
              style={{ background: `linear-gradient(135deg, ${v.palette.background} 0 50%, ${v.palette.primary} 50% 100%)` }} />
          ))}
        </div>
        <Row><ColorField label="Back" value={spec.palette.background} onChange={(v, f) => setColour('background', v, f)} />
          <ColorField label="Brand" value={spec.palette.primary} onChange={(v, f) => setColour('primary', v, f)} /></Row>
        <Row><ColorField label="Accent" value={spec.palette.accent} onChange={(v, f) => setColour('accent', v, f)} />
          <ColorField label="Text" value={spec.palette.text} onChange={(v, f) => setColour('text', v, f)} /></Row>
      </Section>

      <Section title="Font">
        <div className="st-font-grid">
          {TYPOGRAPHY.map(t => (
            <button key={t} className={`st-font${spec.typography === t ? ' on' : ''}`} onClick={() => set({ typography: t })} aria-pressed={spec.typography === t}>
              <span style={{ fontFamily: TYPE_PREVIEW[t].family, fontWeight: TYPE_PREVIEW[t].weight }}>Aa</span>
              <small>{TYPE_PREVIEW[t].label}</small>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Motion">
        <Row>
          <SelectField label="Title" value={spec.titleMotion ?? 'auto'} options={['auto', ...TITLE_MOTIONS].map(v => ({ value: v, label: v === 'auto' ? 'Auto' : nice(v) }))}
            onChange={v => set({ titleMotion: v === 'auto' ? undefined : v as SplashSpec['titleMotion'] })} />
          <SelectField label="Feel" value={spec.motion} options={MOTIONS.map(v => ({ value: v, label: nice(v) }))} onChange={v => set({ motion: v })} />
        </Row>
        <Row>
          <SelectField label="Intro" value={spec.transition} options={TRANSITIONS.map(v => ({ value: v, label: v === 'none' ? 'None' : nice(v) }))} onChange={v => set({ transition: v })} />
          <SelectField label="Outro" value={spec.outro} options={OUTROS.map(v => ({ value: v, label: v === 'none' ? 'None' : nice(v) }))} onChange={v => set({ outro: v })} />
        </Row>
        <Row>
          <SelectField label="Camera" value={spec.camera} options={CAMERAS.map(v => ({ value: v, label: v === 'none' ? 'Still' : nice(v) }))} onChange={v => set({ camera: v })} />
          <SelectField label="Logo" value={spec.introMark === false ? 'off' : 'on'} options={[{ value: 'on', label: 'On intro' }, { value: 'off', label: 'Colour only' }]}
            onChange={v => set({ introMark: v === 'on' })} />
        </Row>
        <RangeField label="Length" min={2000} max={4500} step={100} value={spec.durationMs} onChange={(v, f) => set({ durationMs: v }, f)} />
      </Section>

      <Section title="Style">
        <Row one>
          <SelectField label="Layout" value={spec.layout} options={LAYOUTS.map(v => ({ value: v, label: nice(v) }))} onChange={v => set({ layout: v })} />
        </Row>
        <div className="st-hint">Tip: click any element on the canvas to fine-tune it by hand.</div>
      </Section>
    </>
  );
}
