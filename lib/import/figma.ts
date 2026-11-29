import type { Background } from '@/types/project';
import type { ImportItem, ImportPlan } from './plan';

/** The parts of a Figma REST API node this importer reads. */
export interface FigmaColor { r: number; g: number; b: number; a: number }
export interface FigmaPaint { type: string; visible?: boolean; opacity?: number; color?: FigmaColor; gradientStops?: { position: number; color: FigmaColor }[] }
export interface FigmaBox { x: number; y: number; width: number; height: number }
export interface FigmaNode {
  id: string; name: string; type: string; visible?: boolean;
  children?: FigmaNode[];
  absoluteBoundingBox?: FigmaBox | null; absoluteRenderBounds?: FigmaBox | null;
  fills?: FigmaPaint[]; strokes?: FigmaPaint[]; strokeWeight?: number; effects?: { visible?: boolean }[];
  cornerRadius?: number; rotation?: number; opacity?: number;
  characters?: string;
  style?: { fontFamily?: string; fontWeight?: number; fontSize?: number; letterSpacing?: number; lineHeightPx?: number };
}

/** figma.com/design/KEY/Name?node-id=12-34 → { key, nodeId: "12:34" } */
export function parseFigmaUrl(url: string): { key: string; nodeId?: string } | null {
  const m = url.match(/figma\.com\/(?:file|design|proto|board)\/([A-Za-z0-9]{10,})/);
  if (!m) return null;
  let nodeId: string | undefined;
  try { nodeId = new URL(url).searchParams.get('node-id')?.replace(/-/g, ':') || undefined; } catch { /* keep undefined */ }
  return { key: m[1], nodeId };
}

const hex = (c: FigmaColor) => '#' + [c.r, c.g, c.b].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const shown = (p?: { visible?: boolean }) => p && p.visible !== false;
const solidOf = (paints?: FigmaPaint[]) => {
  const vis = (paints ?? []).filter(shown);
  return vis.length === 1 && vis[0].type === 'SOLID' && vis[0].color ? vis[0] : null;
};

function backgroundOf(frame: FigmaNode): Background | undefined {
  const p = (frame.fills ?? []).filter(shown)[0];
  if (!p) return undefined;
  if (p.type === 'SOLID' && p.color) return { type: 'solid', color: hex(p.color) };
  if (p.type.startsWith('GRADIENT') && p.gradientStops?.length) {
    return { type: 'gradient', direction: p.type === 'GRADIENT_RADIAL' ? 'radial' : 'to-bottom', stops: p.gradientStops.map(s => ({ color: hex(s.color), position: Math.round(s.position * 100) })) };
  }
  return undefined;
}

/** The frame to import: the node itself, or the first frame on a page / in a section. */
export function pickFrame(node: FigmaNode): FigmaNode | null {
  if (['FRAME', 'COMPONENT', 'INSTANCE', 'GROUP', 'COMPONENT_SET'].includes(node.type)) return node;
  for (const c of node.children ?? []) {
    if (c.visible === false) continue;
    const f = pickFrame(c);
    if (f) return f;
  }
  return null;
}

/**
 * Map a frame to an import plan. Single-line text → editable text, plain rectangles and
 * ellipses → shapes, everything else → an image Figma renders for us (`figmaId`).
 */
export function planFromFigma(frame: FigmaNode): { plan: ImportPlan; renderIds: string[] } {
  const fb = frame.absoluteBoundingBox;
  if (!fb || !fb.width || !fb.height) throw new Error('That Figma node has no size.');
  let kids = (frame.children ?? []).filter(c => c.visible !== false);
  // A frame that only wraps one group/frame: use what is inside it.
  while (kids.length === 1 && ['GROUP', 'FRAME'].includes(kids[0].type) && kids[0].children?.length) kids = kids[0].children.filter(c => c.visible !== false);

  const items: (ImportItem & { figmaId?: string })[] = [];
  const renderIds: string[] = [];
  for (const c of kids) {
    const bb = c.absoluteBoundingBox;
    if (!bb || bb.width < 0.5 || bb.height < 0.5) continue;
    const at = { x: bb.x - fb.x, y: bb.y - fb.y, w: bb.width, h: bb.height };
    const opacity = c.opacity != null && c.opacity < 1 ? c.opacity : undefined;
    const noEffects = !(c.effects ?? []).some(shown);
    const flat = !c.rotation || Math.abs(c.rotation) < 0.01;

    if (c.type === 'TEXT' && c.characters && c.style?.fontSize) {
      const fill = solidOf(c.fills);
      const lh = c.style.lineHeightPx || c.style.fontSize * 1.25;
      if (fill?.color && !c.characters.includes('\n') && bb.height <= lh * 1.5 && flat && noEffects) {
        items.push({ kind: 'text', name: c.name || c.characters.slice(0, 40), ...at, opacity, text: {
          content: c.characters, fontFamily: `"${c.style.fontFamily || 'Inter'}", Inter, sans-serif`, fontSize: c.style.fontSize,
          fontWeight: c.style.fontWeight || 400, color: hex(fill.color), letterSpacing: c.style.letterSpacing ? c.style.letterSpacing / c.style.fontSize : undefined,
        } });
        continue;
      }
    }
    if ((c.type === 'RECTANGLE' || c.type === 'ELLIPSE') && flat && noEffects) {
      const fill = solidOf(c.fills), strokes = (c.strokes ?? []).filter(shown), stroke = solidOf(c.strokes);
      if (fill?.color && (strokes.length === 0 || stroke)) {
        items.push({ kind: 'shape', name: c.name, ...at, opacity: (opacity ?? 1) * (fill.opacity ?? 1) < 1 ? (opacity ?? 1) * (fill.opacity ?? 1) : undefined, shape: {
          variant: c.type === 'ELLIPSE' ? 'circle' : 'rect', fill: hex(fill.color), radius: c.cornerRadius || undefined,
          stroke: stroke?.color ? hex(stroke.color) : undefined, strokeWidth: stroke ? c.strokeWeight : undefined,
        } });
        continue;
      }
    }
    // Rendered by Figma, including shadows and anything that pokes outside the box.
    const rb = c.absoluteRenderBounds ?? bb;
    items.push({ kind: 'image', name: c.name, x: rb.x - fb.x, y: rb.y - fb.y, w: rb.width, h: rb.height, figmaId: c.id });
    renderIds.push(c.id);
  }
  if (!items.length) throw new Error('That frame is empty.');
  return { plan: { name: frame.name || 'Figma frame', width: fb.width, height: fb.height, background: backgroundOf(frame), items }, renderIds };
}

/** Image hosts Figma serves renders from (our image proxy only fetches these). */
export function isFigmaImageHost(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && (/^figma-alpha-api\.s3\.[a-z0-9-]+\.amazonaws\.com$/.test(url.hostname) || /(^|\.)figma\.com$/.test(url.hostname) || /(^|\.)figmausercontent\.com$/.test(url.hostname));
  } catch { return false; }
}
