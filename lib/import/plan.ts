import type { Background, Canvas, Layer } from '@/types/project';
import { newLayerId } from '@/lib/engine/layer-ops';

/**
 * A design brought in from outside (SVG, image, Figma) before it becomes layers:
 * a frame of `width × height` source units and the boxes inside it, top-left based.
 */
export interface ImportItem {
  kind: 'image' | 'text' | 'shape';
  name: string;
  x: number; y: number; w: number; h: number;
  rotation?: number;
  opacity?: number;
  src?: string;
  text?: { content: string; fontFamily: string; fontSize: number; fontWeight: number; color: string; letterSpacing?: number };
  shape?: { variant: 'rect' | 'circle'; fill: string; radius?: number; stroke?: string; strokeWidth?: number };
}

export interface ImportPlan {
  name: string;
  width: number;
  height: number;
  background?: Background;
  items: ImportItem[];
}

/**
 * Fit the frame inside the canvas (nothing is cropped) and turn every item into a layer.
 * Items keep their order (first = bottom) and enter one after another, so an imported
 * design moves straight away; everything stays editable afterwards.
 */
export function planToLayers(plan: ImportPlan, canvas: Canvas, duration: number): Layer[] {
  const s = Math.min(canvas.width / plan.width, canvas.height / plan.height);
  const ox = (canvas.width - plan.width * s) / 2, oy = (canvas.height - plan.height * s) / 2;
  const step = Math.min(110, 1100 / Math.max(1, plan.items.length));
  return plan.items.map((it, i) => {
    const start = Math.round(i * step / 10) * 10;
    const base = {
      name: it.name.slice(0, 60) || `Layer ${i + 1}`,
      position: { x: Math.round(ox + (it.x + it.w / 2) * s), y: Math.round(oy + (it.y + it.h / 2) * s) },
      size: { width: Math.max(1, Math.round(it.w * s)), height: Math.max(1, Math.round(it.h * s)) },
      rotation: it.rotation || undefined,
      opacity: it.opacity != null && it.opacity < 1 ? it.opacity : undefined,
      timeline: { start, duration: Math.max(300, duration - start), easing: 'ease-out' as const },
      animation: { enter: it.kind === 'text' ? 'rise' as const : 'pop' as const, enterDuration: 650, exit: 'fade' as const, exitDuration: 300 },
    };
    if (it.kind === 'text' && it.text) {
      const t = it.text;
      return { ...base, id: newLayerId('text'), type: 'text', props: {
        content: t.content, fontFamily: t.fontFamily, fontSize: Math.max(4, Math.round(t.fontSize * s)), fontWeight: t.fontWeight,
        color: t.color, align: 'center', letterSpacing: t.letterSpacing || undefined,
      } } as Layer;
    }
    if (it.kind === 'shape' && it.shape) {
      const sh = it.shape;
      return { ...base, id: newLayerId('shape'), type: 'shape', props: {
        variant: sh.variant, fill: sh.fill, borderRadius: sh.radius ? sh.radius * s : undefined,
        stroke: sh.stroke, strokeWidth: sh.strokeWidth ? sh.strokeWidth * s : undefined,
      } } as Layer;
    }
    return { ...base, id: newLayerId('image'), type: 'image', props: { src: it.src ?? '', alt: it.name, objectFit: 'fill' } } as Layer;
  });
}

/** "rgb(12, 34, 56)" / "rgba(…)" / "#abc" → "#RRGGBB" (alpha dropped), or null. */
export function cssColorToHex(c: string | null | undefined): string | null {
  if (!c) return null;
  const s = c.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + [...s.slice(1)].map(x => x + x).join('')).toUpperCase();
  const m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/i);
  if (!m) return null;
  if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
  return '#' + m.slice(1, 4).map(x => Math.round(Math.min(255, Number(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
}
