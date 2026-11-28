'use client';

import type { Layer, Project } from '@/types/project';
import { cameraAt, layerFrame, type Frame } from '@/lib/engine/animate';
import { drawLayerFrame, fontsReady, loadImages, paintBackground } from '@/lib/engine/canvas-render';

/**
 * Project → Lottie JSON (bodymovin 5.7 format), playable by lottie-web, lottie-android and lottie-ios.
 *
 * Each layer is drawn once in its resting pose into a PNG sprite; its motion (position, scale, rotation,
 * opacity, wipe reveals) and the camera zoom become Lottie keyframes sampled from the same animation
 * engine every other renderer uses. Effects Lottie can't express on mobile (blur, typewriter) fall back
 * to the layer simply fading/appearing.
 */

type Vec = number[];
interface LottieKeyframe { t: number; s: Vec | unknown[]; i?: unknown; o?: unknown }
type Prop = { a: 0; k: Vec | number } | { a: 1; k: LottieKeyframe[] };

export interface LottieOptions {
  /** Sprite resolution relative to the 1080×1920 canvas (0.6 ≈ 650px wide). Lower = smaller file. */
  quality?: number;
  onProgress?: (p: number) => void;
}

const REST: Frame = { visible: true, opacity: 1, x: 0, y: 0, scale: 1, scaleY: 1, rotate: 0, rotateX: 0, rotateY: 0, blur: 0, clip: 0, chars: 1 };
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const same = (a: Vec, b: Vec, eps: number) => a.every((v, i) => Math.abs(v - b[i]) <= eps);

/**
 * Turn per-frame samples into a Lottie property. Keeps only frames where the value changes direction or
 * starts/stops moving, with linear easing between them (dense enough to follow springs and bounces).
 */
function animated(samples: Vec[], eps: number, spatial = false): Prop {
  if (samples.every(v => same(v, samples[0], eps))) return { a: 0, k: samples[0].length === 1 ? samples[0][0] : samples[0] };
  const dims = samples[0].length;
  const lin = spatial
    ? { o: { x: 0, y: 0 }, i: { x: 1, y: 1 } }
    : { o: { x: Array(dims).fill(0), y: Array(dims).fill(0) }, i: { x: Array(dims).fill(1), y: Array(dims).fill(1) } };
  const keep: number[] = [0];
  for (let i = 1; i < samples.length - 1; i++) {
    const prev = samples[keep[keep.length - 1]];
    const next = samples[i + 1];
    const cur = samples[i];
    // Drop the frame if it lies on the straight line between the last kept frame and the next one.
    const span = i + 1 - keep[keep.length - 1];
    const q = (i - keep[keep.length - 1]) / span;
    const interp = prev.map((p, d) => p + (next[d] - p) * q);
    if (!same(cur, interp, eps)) keep.push(i);
  }
  keep.push(samples.length - 1);
  const k: LottieKeyframe[] = keep.map((f, n) => (n === keep.length - 1
    ? { t: f, s: samples[f] }
    : { t: f, s: samples[f], ...lin }));
  return { a: 1, k };
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Crop a canvas to its non-transparent pixels. Returns null when empty. */
function crop(c: HTMLCanvasElement): { canvas: HTMLCanvasElement; x: number; y: number } | null {
  const ctx = c.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] > 2) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const out = canvas(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return { canvas: out, x: x0, y: y0 };
}

const nextFrame = () => new Promise(r => setTimeout(r, 0));

export async function buildLottie(project: Project, opts: LottieOptions = {}): Promise<Record<string, unknown>> {
  const W = project.canvas.width, H = project.canvas.height;
  const fps = project.canvas.fps || 30;
  const q = Math.min(1, Math.max(0.25, opts.quality ?? 0.6));
  const frames = Math.max(1, Math.round((project.duration / 1000) * fps));
  const timeAt = (k: number) => Math.min(project.duration, (k / fps) * 1000);

  const images = await loadImages(project);
  await fontsReady();

  const assets: Record<string, unknown>[] = [];
  const out: Record<string, unknown>[] = []; // bottom → top; reversed at the end (Lottie lists top first)

  // ---- background (not affected by the camera, like the other renderers) ----
  const bg = canvas(W * q, H * q);
  paintBackground(bg.getContext('2d')!, project, bg.width, bg.height, images);
  assets.push({ id: 'bg', w: bg.width, h: bg.height, u: '', p: bg.toDataURL('image/png'), e: 1 });
  out.push({
    ddd: 0, ty: 2, nm: 'Background', refId: 'bg', sr: 1, ao: 0, ip: 0, op: frames + 1, st: 0, bm: 0,
    ks: { o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, p: { a: 0, k: [W / 2, H / 2, 0] }, a: { a: 0, k: [bg.width / 2, bg.height / 2, 0] }, s: { a: 0, k: [100 / q, 100 / q, 100] } },
  });

  // ---- camera: a null parent that zooms around the focus point ----
  const zooms: Vec[] = [];
  for (let k = 0; k <= frames; k++) zooms.push([round(cameraAt(project, timeAt(k)).zoom * 100, 3)]);
  const hasCamera = !!project.camera && zooms.some(z => Math.abs(z[0] - 100) > 0.01);
  const focus = cameraAt(project, 0);
  const CAMERA_IND = 1;

  const layers = [...project.layers].filter(l => l.visible !== false).sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  const scratchW = W * q * 2, scratchH = H * q * 2;

  for (let n = 0; n < layers.length; n++) {
    const layer = layers[n] as Layer;
    opts.onProgress?.(0.05 + (n / layers.length) * 0.9);
    if (n % 4 === 0) await nextFrame(); // keep the page responsive

    // Sample the motion first: skip layers that are never on screen.
    const fr: Frame[] = [];
    for (let k = 0; k <= frames; k++) fr.push(layerFrame(layer, timeAt(k)));
    const shown = fr.map(f => f.visible && f.opacity > 0.001);
    const first = shown.indexOf(true);
    if (first < 0) continue;
    const last = shown.lastIndexOf(true);

    // Sprite: the layer in its resting pose, centred on a scratch canvas, then cropped.
    const sc = canvas(scratchW, scratchH);
    const ctx = sc.getContext('2d')!;
    ctx.translate(scratchW / 2 - layer.position.x * q, scratchH / 2 - layer.position.y * q);
    const mid = layer.timeline.start + layer.timeline.duration / 2;
    drawLayerFrame(ctx, layer, REST, mid, q, images, W, H);
    const cropped = crop(sc);
    if (!cropped) continue;
    const ax = scratchW / 2 - cropped.x, ay = scratchH / 2 - cropped.y;
    const id = `img_${n}`;
    assets.push({ id, w: cropped.canvas.width, h: cropped.canvas.height, u: '', p: cropped.canvas.toDataURL('image/png'), e: 1 });

    const ks = {
      o: animated(fr.map(f => [f.visible ? round(f.opacity * 100, 1) : 0]), 0.3),
      r: animated(fr.map(f => [round(f.rotate, 2)]), 0.05),
      p: animated(fr.map(f => [round(layer.position.x + f.x, 1), round(layer.position.y + f.y, 1), 0]), 0.3, true),
      a: { a: 0, k: [round(ax, 1), round(ay, 1), 0] },
      s: animated(fr.map(f => {
        const sx = f.scale * Math.cos((f.rotateY * Math.PI) / 180);
        const sy = f.scale * f.scaleY * Math.cos((f.rotateX * Math.PI) / 180);
        return [round(sx * 100 / q, 2), round(sy * 100 / q, 2), 100];
      }), 0.1),
    };

    // Wipe reveals (clip from the right edge) become an animated rectangle mask.
    const w = (layer.size?.width ?? 0) * q, h = (layer.size?.height ?? 0) * q;
    let masks: unknown[] | undefined;
    if (w && fr.some(f => f.clip > 0.05)) {
      const left = ax - w / 2, top = ay - h / 2 - 2 * q, bottom = ay + h / 2 + 2 * q;
      const rect = (f: Frame) => {
        const right = left + w * (1 - Math.max(0, Math.min(100, f.clip)) / 100);
        return [round(left, 1), round(top, 1), round(right, 1), round(bottom, 1)];
      };
      const prop = animated(fr.map(rect), 0.3);
      const shape = (v: Vec) => ({ c: true, i: [[0, 0], [0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0], [0, 0]], v: [[v[0], v[1]], [v[2], v[1]], [v[2], v[3]], [v[0], v[3]]] });
      const pt = prop.a === 0
        ? { a: 0, k: shape(prop.k as Vec) }
        : { a: 1, k: prop.k.map(kf => ({ ...kf, s: [shape(kf.s as Vec)], ...(kf.i ? { i: { x: 1, y: 1 }, o: { x: 0, y: 0 } } : {}) })) };
      masks = [{ inv: false, mode: 'a', nm: 'Wipe', pt, o: { a: 0, k: 100 }, x: { a: 0, k: 0 } }];
    }

    out.push({
      ddd: 0, ty: 2, nm: layer.name, refId: id, sr: 1, ao: 0, ip: first, op: last + 1, st: 0, bm: 0, ks,
      ...(hasCamera ? { parent: CAMERA_IND } : {}),
      ...(masks ? { hasMask: true, masksProperties: masks } : {}),
    });
  }

  const ordered = out.reverse(); // Lottie draws the first layer on top
  if (hasCamera) {
    ordered.unshift({
      ddd: 0, ty: 3, nm: 'Camera', sr: 1, ao: 0, ip: 0, op: frames + 1, st: 0, bm: 0,
      ks: { o: { a: 0, k: 0 }, r: { a: 0, k: 0 }, p: { a: 0, k: [focus.x, focus.y, 0] }, a: { a: 0, k: [focus.x, focus.y, 0] },
        s: (() => { const z = animated(zooms, 0.01); return z.a === 0 ? { a: 0, k: [z.k as number, z.k as number, 100] } : { a: 1, k: z.k.map(kf => ({ ...kf, s: [(kf.s as Vec)[0], (kf.s as Vec)[0], 100], ...(kf.i ? { i: { x: [1, 1, 1], y: [1, 1, 1] }, o: { x: [0, 0, 0], y: [0, 0, 0] } } : {}) })) }; })() },
    });
  }
  ordered.forEach((l, i) => { l.ind = i + 1; });
  // Parent index must point at the camera layer, which is now first.
  opts.onProgress?.(1);

  return {
    v: '5.7.4', fr: fps, ip: 0, op: frames + 1, w: W, h: H, nm: project.name, ddd: 0,
    meta: { g: 'RippleOne' },
    assets, layers: ordered, markers: [],
  };
}
