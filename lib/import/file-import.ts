import type { Canvas } from '@/types/project';
import { cssColorToHex, type ImportItem, type ImportPlan } from './plan';

/**
 * Browser-side import of design files exported from Figma, Canva, Illustrator…
 *  - SVG: every top-level element becomes its own layer (cropped to its own box, with only
 *    the gradients / clip paths / images it uses), a full-size backdrop becomes the canvas
 *    background, and single-line <text> becomes editable text.
 *  - PNG / JPG / WebP: one image layer (a full-screen design fills the canvas, a logo sits centred).
 */

const MAX_LAYERS = 40;
const NON_VISUAL = new Set(['defs', 'style', 'title', 'desc', 'metadata', 'script', 'clipPath', 'mask', 'linearGradient',
  'radialGradient', 'pattern', 'filter', 'symbol', 'marker', 'font', 'font-face']);

const readText = (f: File) => f.text();
const readDataUrl = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
const svgUrl = (markup: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
const baseName = (n: string) => n.replace(/\.[^.]+$/, '');

export async function fileToPlan(file: File, canvas: Canvas): Promise<ImportPlan> {
  const type = file.type || '';
  if (type === 'image/svg+xml' || /\.svg$/i.test(file.name)) return svgToPlan(await readText(file), baseName(file.name));
  if (/^image\/(png|jpe?g|webp|gif)$/.test(type) || /\.(png|jpe?g|webp|gif)$/i.test(file.name)) return rasterToPlan(file, canvas);
  throw new Error('Choose an SVG, PNG, JPG or WebP file (or a RippleOne .json project).');
}

async function rasterToPlan(file: File, canvas: Canvas): Promise<ImportPlan> {
  if (file.size > 15 * 1024 * 1024) throw new Error('That image is over 15 MB. Export it smaller and try again.');
  const src = await readDataUrl(file);
  const img = new Image();
  img.src = src;
  await img.decode().catch(() => { throw new Error('This image could not be opened.'); });
  const w = img.naturalWidth, h = img.naturalHeight;
  const canvasRatio = canvas.width / canvas.height, ratio = w / h;
  // A full screen (same shape as the canvas, large) fills the canvas; anything else is a logo/graphic.
  const fullScreen = Math.abs(ratio - canvasRatio) / canvasRatio < 0.12 && w >= 600;
  const frameW = fullScreen ? w : Math.max(w / 0.7, (h / 0.55) * canvasRatio);
  const frameH = frameW / canvasRatio;
  return {
    name: baseName(file.name), width: frameW, height: frameH,
    items: [{ kind: 'image', name: baseName(file.name), x: (frameW - w) / 2, y: (frameH - h) / 2, w, h, src }],
  };
}

export async function svgToPlan(text: string, name = 'Imported design'): Promise<ImportPlan> {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('This SVG file could not be read.');
  let [vx, vy, vw, vh] = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (!(vw > 0 && vh > 0)) { vx = 0; vy = 0; vw = parseFloat(root.getAttribute('width') || ''); vh = parseFloat(root.getAttribute('height') || ''); }
  if (!(vw > 0 && vh > 0)) throw new Error('This SVG has no size. Export it again with a width and height.');

  // Render it off screen at 1 unit = 1 px so elements can be measured.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-200000px;top:0;visibility:hidden;pointer-events:none;contain:strict;width:1px;height:1px;overflow:visible';
  const svg = document.importNode(root, true) as unknown as SVGSVGElement;
  svg.setAttribute('width', String(vw)); svg.setAttribute('height', String(vh)); svg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
  host.appendChild(svg);
  document.body.appendChild(host);
  try {
    const ser = new XMLSerializer();
    const sr = svg.getBoundingClientRect();
    const k = vw / (sr.width || vw);
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: vx + (r.left - sr.left) * k, y: vy + (r.top - sr.top) * k, w: r.width * k, h: r.height * k };
    };
    // Things elements may point at: url(#id) and href="#id".
    const byId = new Map<string, Element>();
    svg.querySelectorAll('[id]').forEach(e => byId.set(e.id, e));
    const styles = [...svg.querySelectorAll('style')].map(s => ser.serializeToString(s)).join('');
    const refsOf = (markup: string, seen: Set<string>) => {
      const out: string[] = [];
      const re = /url\(\s*['"]?#([^'")\s]+)['"]?\s*\)|href="#([^"]+)"/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(markup))) {
        const id = m[1] || m[2];
        if (seen.has(id)) continue;
        seen.add(id);
        const target = byId.get(id);
        if (!target || !NON_VISUAL.has(target.localName) && !target.closest('defs')) continue;
        const s = ser.serializeToString(target);
        out.push(s, ...refsOf(s, seen));
      }
      return out;
    };
    // Root presentation attributes (Figma puts fill="none" on the root) carry over to each piece.
    const rootAttrs = [...root.attributes].filter(a => !/^(width|height|viewBox|x|y|xmlns(:.*)?|version|id|class)$/.test(a.name))
      .map(a => `${a.name}="${a.value.replace(/"/g, '&quot;')}"`).join(' ');

    // Step through wrapper groups (Figma wraps a frame in <g clip-path=…>).
    const chain: Element[] = [];
    let parent: Element = svg;
    for (;;) {
      const vis = [...parent.children].filter(c => !NON_VISUAL.has(c.localName));
      if (vis.length === 1 && vis[0].localName === 'g' && vis[0].children.length) { chain.push(vis[0]); parent = vis[0]; } else break;
    }
    let kids = [...parent.children].filter(c => !NON_VISUAL.has(c.localName) && (c as SVGGraphicsElement).getBBox);
    const opens = chain.map(g => { const c = g.cloneNode(false) as Element; return ser.serializeToString(c).replace(/\s*\/>$/, '>').replace(/<\/g>$/, ''); }).join('');
    const closes = '</g>'.repeat(chain.length);
    const piece = (els: Element[], b: { x: number; y: number; w: number; h: number }) => {
      const body = els.map(e => ser.serializeToString(e)).join('');
      const defs = refsOf(opens + body, new Set());
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${rootAttrs} viewBox="${b.x} ${b.y} ${b.w} ${b.h}" width="${b.w}" height="${b.h}">`
        + `${styles}${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${opens}${body}${closes}</svg>`;
    };

    let background: ImportPlan['background'];
    const items: ImportItem[] = [];
    // A plain full-size first shape is the frame's fill → canvas background.
    const first = kids[0];
    if (first && ['rect', 'path'].includes(first.localName)) {
      const b = box(first), fill = cssColorToHex(getComputedStyle(first).fill);
      if (fill && b.w >= vw * 0.97 && b.h >= vh * 0.97 && !first.getAttribute('filter')) { background = { type: 'solid', color: fill }; kids = kids.slice(1); }
    }
    const visible = kids.filter(e => { const b = box(e); return b.w > 0.5 && b.h > 0.5 && getComputedStyle(e).display !== 'none'; });
    const head = visible.slice(0, MAX_LAYERS - 1), rest = visible.slice(MAX_LAYERS - 1);
    if (rest.length === 1) head.push(rest.pop()!);
    const label = (e: Element, i: number) => (e.getAttribute('id') || e.getAttribute('data-name') || e.getAttribute('aria-label') || `${e.localName === 'g' ? 'Group' : e.localName} ${i + 1}`)
      .replace(/_\d+$/, '').replace(/[_-]+/g, ' ').trim();

    head.forEach((e, i) => {
      const b = box(e);
      if (e.localName === 'text') {
        const t = (e.textContent || '').replace(/\s+/g, ' ').trim();
        const lines = new Set([...e.querySelectorAll('tspan')].map(s => s.getAttribute('y')).filter(Boolean));
        const cs = getComputedStyle(e);
        const color = cssColorToHex(cs.fill);
        if (t && lines.size <= 1 && color) {
          items.push({ kind: 'text', name: t.slice(0, 40), ...b, text: { content: t, fontFamily: cs.fontFamily || 'Inter, sans-serif', fontSize: parseFloat(cs.fontSize) || 16, fontWeight: Number(cs.fontWeight) || 400, color } });
          return;
        }
      }
      const pad = Math.max(1, Math.max(b.w, b.h) * 0.03);
      const pb = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
      items.push({ kind: 'image', name: label(e, i), ...pb, src: svgUrl(piece([e], pb)) });
    });
    if (rest.length) {
      const bs = rest.map(box);
      const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y));
      const ub = { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y };
      items.push({ kind: 'image', name: 'Other elements', ...ub, src: svgUrl(piece(rest, ub)) });
    }
    if (!items.length) throw new Error('Nothing visible was found in this SVG.');
    // Items are relative to the viewBox origin.
    items.forEach(it => { it.x -= vx; it.y -= vy; });
    return { name, width: vw, height: vh, background, items };
  } finally {
    host.remove();
  }
}

/** Fetch images through our proxy and inline them, so the project works offline and exports cleanly. */
export async function inlineImages(plan: ImportPlan, onProgress?: (done: number, total: number) => void): Promise<ImportPlan> {
  const todo = plan.items.filter(i => i.kind === 'image' && i.src && !i.src.startsWith('data:'));
  let done = 0;
  await Promise.all(todo.map(async it => {
    const res = await fetch(it.src!);
    if (!res.ok) throw new Error('An image from Figma could not be downloaded. Try again.');
    it.src = await readDataUrl(await res.blob());
    onProgress?.(++done, todo.length);
  }));
  return plan;
}
