'use client';

import type {
  AnimationType, Background, IdleType, ImageLayer, Layer, ParticleLayer, Project, ShapeLayer, TextLayer,
} from '@/types/project';
import { ColorField, NumberField, RangeField, Row, Section, SelectField, TextField } from './fields';

const ENTERS: AnimationType[] = ['none', 'pop', 'rise', 'blurIn', 'expand', 'zoomDepth', 'tumble', 'flip', 'flipY', 'swing', 'drop', 'spinIn',
  'grow', 'wipe', 'fade', 'scaleFade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'zoomIn', 'zoomOut', 'glow', 'glitch', 'typewriter'];
const EXITS: AnimationType[] = ['none', 'fade', 'expand', 'zoomThrough', 'shrink', 'blurIn', 'slideUp', 'zoomOut', 'clearUp', 'clearDown', 'clearLeft', 'clearRight'];
const IDLES: Array<IdleType | 'none'> = ['none', 'float', 'breathe', 'tilt', 'spin3d', 'spin', 'sway', 'bounce', 'ripple', 'orbit', 'shimmer'];
export const FONTS = [
  { value: 'Outfit, sans-serif', label: 'Outfit' },
  { value: 'Syne, sans-serif', label: 'Syne' },
  { value: '"Space Grotesk", sans-serif', label: 'Space Grotesk' },
  { value: '"Playfair Display", Georgia, serif', label: 'Playfair Display' },
  { value: 'Nunito, sans-serif', label: 'Nunito' },
  { value: '"Bebas Neue", Impact, sans-serif', label: 'Bebas Neue' },
  { value: 'Inter, sans-serif', label: 'Inter' },
  { value: '-apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif', label: 'SF Pro' },
  { value: 'Georgia, "Times New Roman", serif', label: 'Georgia' },
  { value: '"Instrument Serif", Georgia, serif', label: 'Instrument Serif' },
  { value: '"JetBrains Mono", monospace', label: 'JetBrains Mono' },
];

type Changes = Partial<Layer> & Record<string, unknown>;

interface Props {
  project: Project;
  layer: Layer | null;
  onLayer: (changes: Changes, final: boolean) => void;
  onProject: (changes: Partial<Project>, final: boolean) => void;
  onDuration: (d: number, final: boolean) => void;
}

export function Inspector({ project, layer, onLayer, onProject, onDuration }: Props) {
  if (!layer) return <ProjectInspector project={project} onProject={onProject} onDuration={onDuration} />;

  const a = layer.animation ?? {};
  const anim = (c: Record<string, unknown>, final = true) => onLayer({ animation: { ...a, ...c } } as unknown as Changes, final);
  const props = (c: Record<string, unknown>, final = true) => onLayer({ props: c } as unknown as Changes, final);

  return (
    <>
      <Section title="Layer" aside={<span className="st-badge">{layer.type}</span>}>
        <Row one><TextField label="Name" value={layer.name} onChange={v => onLayer({ name: v }, true)} /></Row>
      </Section>

      <Section title="Transform">
        <Row>
          <NumberField label="X" value={layer.position.x} onChange={(v, f) => onLayer({ position: { x: v, y: layer.position.y } }, f)} />
          <NumberField label="Y" value={layer.position.y} onChange={(v, f) => onLayer({ position: { x: layer.position.x, y: v } }, f)} />
        </Row>
        {layer.size && (
          <Row>
            <NumberField label="W" min={1} value={layer.size.width} onChange={(v, f) => onLayer({ size: { width: v, height: layer.size!.height } }, f)} />
            <NumberField label="H" min={1} value={layer.size.height} onChange={(v, f) => onLayer({ size: { width: layer.size!.width, height: v } }, f)} />
          </Row>
        )}
        <Row>
          <NumberField label="Scale" step={0.01} precision={2} min={0.05} max={10} value={layer.scale ?? 1} onChange={(v, f) => onLayer({ scale: v }, f)} />
          <NumberField label="Rotate" suffix="°" min={-360} max={360} value={layer.rotation ?? 0} onChange={(v, f) => onLayer({ rotation: v }, f)} />
        </Row>
        <RangeField label="Opacity" min={0} max={1} step={0.01} value={layer.opacity ?? 1} onChange={(v, f) => onLayer({ opacity: v }, f)} />
        <RangeField label="Depth" min={-1} max={1} step={0.05} value={layer.depth ?? 0} onChange={(v, f) => onLayer({ depth: v }, f)} />
      </Section>

      <Section title="Timing">
        <Row>
          <NumberField label="Start" suffix="ms" step={10} min={0} max={project.duration - 100} value={layer.timeline.start}
            onChange={(v, f) => onLayer({ timeline: { ...layer.timeline, start: v, duration: Math.min(layer.timeline.duration, project.duration - v) } }, f)} />
          <NumberField label="Length" suffix="ms" step={10} min={100} max={project.duration - layer.timeline.start} value={layer.timeline.duration}
            onChange={(v, f) => onLayer({ timeline: { ...layer.timeline, duration: v } }, f)} />
        </Row>
      </Section>

      <Section title="Animation">
        <Row>
          <SelectField label="In" value={a.enter ?? 'none'} options={ENTERS} onChange={v => anim({ enter: v })} />
          <NumberField label="ms" step={10} min={0} max={5000} value={a.enterDuration ?? 600} onChange={(v, f) => anim({ enterDuration: v }, f)} />
        </Row>
        <Row>
          <SelectField label="Out" value={a.exit ?? 'none'} options={EXITS} onChange={v => anim({ exit: v })} />
          <NumberField label="ms" step={10} min={0} max={5000} value={a.exitDuration ?? 400} onChange={(v, f) => anim({ exitDuration: v }, f)} />
        </Row>
        <Row>
          <SelectField label="Loop" value={a.idle ?? 'none'} options={IDLES} onChange={v => anim({ idle: v === 'none' ? undefined : v })} />
          <NumberField label="Cycle" suffix="ms" step={50} min={200} max={20000} value={a.idlePeriod ?? 2400} onChange={(v, f) => anim({ idlePeriod: v }, f)} />
        </Row>
        {a.idle && (
          <Row>
            <NumberField label="Amount" step={0.5} precision={2} value={a.idleAmount ?? 0} onChange={(v, f) => anim({ idleAmount: v }, f)} />
            <NumberField label="Offset" suffix="ms" step={50} value={a.idlePhase ?? 0} onChange={(v, f) => anim({ idlePhase: v }, f)} />
          </Row>
        )}
      </Section>

      {layer.type === 'text' && <TextStyle layer={layer as TextLayer} props={props} />}
      {layer.type === 'shape' && <ShapeStyle layer={layer as ShapeLayer} props={props} />}
      {layer.type === 'image' && <ImageStyle layer={layer as ImageLayer} props={props} />}
      {layer.type === 'particle' && <ParticleStyle layer={layer as ParticleLayer} props={props} />}
    </>
  );
}

type PropsFn = (c: Record<string, unknown>, final?: boolean) => void;

function TextStyle({ layer, props }: { layer: TextLayer; props: PropsFn }) {
  const p = layer.props;
  return (
    <Section title="Text">
      <Row one><TextField area label="Content" value={p.content} onChange={v => props({ content: v })} /></Row>
      <Row one><SelectField label="Font" value={FONTS.find(f => f.value === p.fontFamily)?.value ?? p.fontFamily}
        options={FONTS.some(f => f.value === p.fontFamily) ? FONTS : [{ value: p.fontFamily, label: p.fontFamily.split(',')[0].replace(/"/g, '') }, ...FONTS]}
        onChange={v => props({ fontFamily: v })} /></Row>
      <Row>
        <NumberField label="Size" min={6} max={600} value={p.fontSize} onChange={(v, f) => props({ fontSize: v }, f)} />
        <SelectField label="Weight" value={String(p.fontWeight)} options={['300', '400', '500', '600', '700', '800', '900']} onChange={v => props({ fontWeight: Number(v) })} />
      </Row>
      <Row one><ColorField label="Colour" value={p.color} onChange={(v, f) => props({ color: v }, f)} /></Row>
      <Row>
        <NumberField label="Tracking" step={0.01} precision={2} min={-0.2} max={1} value={p.letterSpacing ?? 0} onChange={(v, f) => props({ letterSpacing: v }, f)} />
        <SelectField label="Glow" value={p.textShadow ? 'on' : 'off'} options={['off', 'on']}
          onChange={v => props({ textShadow: v === 'on' ? `0 0 28px ${p.color}` : undefined })} />
      </Row>
    </Section>
  );
}

function ShapeStyle({ layer, props }: { layer: ShapeLayer; props: PropsFn }) {
  const p = layer.props;
  return (
    <Section title="Shape">
      <Row one><SelectField label="Type" value={p.variant} options={['rect', 'circle', 'line']} onChange={v => props({ variant: v })} /></Row>
      <Row one><ColorField label="Fill" value={p.fill} onChange={(v, f) => props({ fill: v }, f)} /></Row>
      <Row one><ColorField label="Stroke" value={p.stroke ?? 'transparent'} onChange={(v, f) => props({ stroke: v }, f)} /></Row>
      <Row>
        <NumberField label="Stroke" min={0} max={200} value={p.strokeWidth ?? 0} onChange={(v, f) => props({ strokeWidth: v }, f)} />
        <NumberField label="Radius" min={0} max={2000} value={p.borderRadius ?? 0} onChange={(v, f) => props({ borderRadius: v }, f)} />
      </Row>
    </Section>
  );
}

function ImageStyle({ layer, props }: { layer: ImageLayer; props: PropsFn }) {
  const p = layer.props;
  return (
    <Section title="Image">
      <div style={{ height: 96, borderRadius: 10, background: 'var(--soft)', display: 'grid', placeItems: 'center', marginBottom: 8, overflow: 'hidden' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.src} alt={p.alt || layer.name} style={{ maxWidth: '90%', maxHeight: 86, objectFit: 'contain' }} />
      </div>
      <Row>
        <SelectField label="Fit" value={p.objectFit ?? 'contain'} options={['contain', 'cover', 'fill']} onChange={v => props({ objectFit: v })} />
        <label className="st-btn" style={{ height: 30 }}>
          Replace…
          <input type="file" accept="image/*" hidden onChange={e => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => props({ src: String(reader.result), alt: file.name });
            reader.readAsDataURL(file);
          }} />
        </label>
      </Row>
    </Section>
  );
}

function ParticleStyle({ layer, props }: { layer: ParticleLayer; props: PropsFn }) {
  const p = layer.props;
  return (
    <Section title="Particles">
      <Row one><ColorField label="Colour" value={p.color} onChange={(v, f) => props({ color: v }, f)} /></Row>
      <Row>
        <NumberField label="Count" min={1} max={30} value={p.count} onChange={(v, f) => props({ count: v }, f)} />
        <NumberField label="Size" min={1} max={40} value={p.size} onChange={(v, f) => props({ size: v }, f)} />
      </Row>
      <Row one><NumberField label="Speed" step={0.05} precision={2} min={0} max={4} value={p.speed} onChange={(v, f) => props({ speed: v }, f)} /></Row>
    </Section>
  );
}

function ProjectInspector({ project, onProject, onDuration }: { project: Project; onProject: Props['onProject']; onDuration: Props['onDuration'] }) {
  const bg = project.background;
  const setBg = (b: Background, final = true) => onProject({ background: b }, final);
  return (
    <>
      <Section title="Project">
        <Row one><TextField label="Name" value={project.name} onChange={v => onProject({ name: v }, true)} /></Row>
        <Row>
          <NumberField label="Length" suffix="ms" step={100} min={500} max={30000} value={project.duration} onChange={onDuration} />
          <NumberField label="FPS" min={12} max={60} value={project.canvas.fps} onChange={(v, f) => onProject({ canvas: { ...project.canvas, fps: v } }, f)} />
        </Row>
        <Row>
          <NumberField label="W" min={100} max={4096} value={project.canvas.width} onChange={(v, f) => onProject({ canvas: { ...project.canvas, width: v } }, f)} />
          <NumberField label="H" min={100} max={4096} value={project.canvas.height} onChange={(v, f) => onProject({ canvas: { ...project.canvas, height: v } }, f)} />
        </Row>
      </Section>
      <Section title="Background">
        <Row one>
          <SelectField label="Type" value={bg.type === 'gradient' ? (bg.direction === 'radial' ? 'radial' : 'linear') : 'solid'}
            options={['solid', 'linear', 'radial']}
            onChange={v => {
              const c1 = bg.type === 'solid' ? bg.color : bg.type === 'gradient' ? bg.stops[0].color : '#FFFFFF';
              const c2 = bg.type === 'gradient' ? bg.stops[bg.stops.length - 1].color : '#E5E7EB';
              setBg(v === 'solid' ? { type: 'solid', color: c1 } : {
                type: 'gradient', direction: v === 'radial' ? 'radial' : 'to-bottom',
                stops: [{ color: c1, position: 0 }, { color: c2, position: 100 }],
              });
            }} />
        </Row>
        {bg.type === 'solid' && <Row one><ColorField label="Colour" value={bg.color} onChange={(v, f) => setBg({ type: 'solid', color: v }, f)} /></Row>}
        {bg.type === 'gradient' && bg.stops.map((s, i) => (
          <Row one key={i}>
            <ColorField label={i === 0 ? 'From' : 'To'} value={s.color}
              onChange={(v, f) => setBg({ ...bg, stops: bg.stops.map((x, j) => (j === i ? { ...x, color: v } : x)) }, f)} />
          </Row>
        ))}
      </Section>
      <div className="st-empty">Select a layer on the canvas or timeline to edit it.<br />Drag field labels to scrub values.</div>
    </>
  );
}
