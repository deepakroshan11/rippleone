'use client';

import type { Project, Layer, TextLayer, ImageLayer, ShapeLayer, ParticleLayer } from '@/types/project';
import { layerFrame, cameraAt, type Frame } from '@/lib/engine/animate';

/**
 * Canvas renderer: draws any frame of a Project into a 2D canvas using the same
 * animation engine as the editor. Powers MP4/WebM video export and PNG posters.
 * 3D rotations are projected as foreshortening (cos of the angle) — enough for
 * flips, coin spins and tilts to read correctly on video.
 */

export type ImageCache = Map<string, { img: HTMLImageElement; aspect: number }>;

/** SVG data URIs carry only a viewBox; read it so images keep their aspect ratio. */
function svgAspect(src: string): number | null {
  if (!src.startsWith('data:image/svg')) return null;
  // Match on the raw URI (encoded or not) — decoding a truncated slice can throw.
  const head = src.slice(0, 1200).replace(/%20/g, ' ').replace(/%27|%22/g, "'");
  const m = /viewBox=['"]?\s*([\d.-]+)[\s,]+([\d.-]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(head);
  return m && Number(m[4]) > 0 ? Number(m[3]) / Number(m[4]) : null;
}

export async function loadImages(project: Project): Promise<ImageCache> {
  const cache: ImageCache = new Map();
  const srcs = new Set<string>();
  for (const l of project.layers) if (l.type === 'image') srcs.add((l as ImageLayer).props.src);
  if (project.background.type === 'image') srcs.add(project.background.src);
  await Promise.all([...srcs].map(src => new Promise<void>(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const aspect = svgAspect(src) ?? (img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1);
      cache.set(src, { img, aspect });
      resolve();
    };
    img.onerror = () => resolve();
    img.src = src;
  })));
  return cache;
}

/** Wait for web fonts, but never longer than `ms` (a blocked font request must not hang an export). */
export function fontsReady(ms = 2000): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  return Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, ms))]);
}

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function paintBackground(ctx: CanvasRenderingContext2D, project: Project, W: number, H: number, images: ImageCache) {
  const bg = project.background;
  if (bg.type === 'solid') {
    ctx.fillStyle = bg.color;
  } else if (bg.type === 'gradient') {
    let g: CanvasGradient;
    if (bg.direction === 'radial') {
      g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W / 2, H / 2));
    } else if (bg.direction === 'to-right') {
      g = ctx.createLinearGradient(0, 0, W, 0);
    } else if (bg.direction === 'to-top-right') {
      g = ctx.createLinearGradient(0, H, W, 0);
    } else {
      g = ctx.createLinearGradient(0, 0, 0, H);
    }
    for (const s of bg.stops) g.addColorStop(Math.min(1, Math.max(0, s.position / 100)), s.color);
    ctx.fillStyle = g;
  } else {
    const entry = images.get(bg.src);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    if (entry) ctx.drawImage(entry.img, 0, 0, W, H);
    return;
  }
  ctx.fillRect(0, 0, W, H);
}

/** Parse a CSS text-shadow like "0 0 28px rgba(…)" into canvas shadow settings. */
function applyTextShadow(ctx: CanvasRenderingContext2D, shadow: string | undefined, s: number) {
  if (!shadow) return;
  const m = /(-?[\d.]+)px?\s+(-?[\d.]+)px?\s+([\d.]+)px\s+(.+)/.exec(shadow.trim());
  if (!m) return;
  ctx.shadowOffsetX = Number(m[1]) * s;
  ctx.shadowOffsetY = Number(m[2]) * s;
  ctx.shadowBlur = Number(m[3]) * s;
  ctx.shadowColor = m[4];
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: Layer, time: number, s: number, images: ImageCache, canvasW: number, canvasH: number) {
  drawLayerFrame(ctx, layer, layerFrame(layer, time), time, s, images, canvasW, canvasH);
}

/** Draw one layer with an explicit animation frame (the Lottie exporter draws each layer in its resting pose). */
export function drawLayerFrame(ctx: CanvasRenderingContext2D, layer: Layer, f: Frame, time: number, s: number, images: ImageCache, canvasW: number, canvasH: number) {
  if (!f.visible || f.opacity <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = f.opacity;
  ctx.translate((layer.position.x + f.x) * s, (layer.position.y + f.y) * s);
  if (f.rotate) ctx.rotate((f.rotate * Math.PI) / 180);
  const sx = f.scale * Math.cos((f.rotateY * Math.PI) / 180);
  const sy = f.scale * f.scaleY * Math.cos((f.rotateX * Math.PI) / 180);
  ctx.scale(Math.abs(sx) < 0.001 ? 0.001 : sx, Math.abs(sy) < 0.001 ? 0.001 : sy);
  if (f.blur > 0.05) ctx.filter = `blur(${f.blur * s}px)`;

  const w = (layer.size?.width ?? 0) * s;
  const h = (layer.size?.height ?? 0) * s;
  if (f.clip > 0.05 && w) {
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2 - 2, w * (1 - f.clip / 100), h + 4);
    ctx.clip();
  }

  if (layer.type === 'text') {
    const p = (layer as TextLayer).props;
    const size = p.fontSize * s;
    ctx.font = `${p.fontWeight} ${size}px ${p.fontFamily}`;
    ctx.fillStyle = p.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (p.letterSpacing && 'letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${p.letterSpacing * size}px`;
    }
    applyTextShadow(ctx, p.textShadow, s);
    const text = f.chars < 1 ? p.content.slice(0, Math.ceil(p.content.length * f.chars)) : p.content;
    ctx.fillText(text, 0, 0);
  } else if (layer.type === 'shape') {
    const p = (layer as ShapeLayer).props;
    const sw = (p.strokeWidth ?? 1) * s;
    const path = (inset: number) => {
      ctx.beginPath();
      if (p.variant === 'circle') ctx.ellipse(0, 0, Math.max(0, w / 2 - inset), Math.max(0, h / 2 - inset), 0, 0, Math.PI * 2);
      else ctx.roundRect(-w / 2 + inset, -h / 2 + inset, Math.max(0, w - inset * 2), Math.max(0, h - inset * 2),
        Math.max(0, Math.min((p.borderRadius ?? 0) * s - inset, Math.min(w, h) / 2)));
    };
    if (p.fill && p.fill !== 'transparent' && p.variant !== 'line') {
      path(0);
      ctx.fillStyle = p.fill;
      ctx.fill();
    }
    if (p.stroke) {
      path(sw / 2); // CSS borders sit inside the box (border-box)
      ctx.lineWidth = sw;
      ctx.strokeStyle = p.stroke;
      ctx.stroke();
    }
  } else if (layer.type === 'image') {
    const p = (layer as ImageLayer).props;
    const entry = images.get(p.src);
    if (entry && w && h) {
      let dw = w, dh = h;
      const box = w / h;
      if (p.objectFit === 'cover') {
        if (entry.aspect > box) dw = h * entry.aspect; else dh = w / entry.aspect;
      } else if (p.objectFit !== 'fill') {
        if (entry.aspect > box) dh = w / entry.aspect; else dw = h * entry.aspect;
      }
      if (p.objectFit === 'cover') {
        ctx.beginPath();
        ctx.rect(-w / 2, -h / 2, w, h);
        ctx.clip();
      }
      ctx.drawImage(entry.img, -dw / 2, -dh / 2, dw, dh);
    }
  } else if (layer.type === 'particle') {
    const p = (layer as ParticleLayer).props;
    const PW = (layer.size?.width || canvasW) * s, PH = (layer.size?.height || canvasH) * s;
    const drift = time * 0.00004 * (p.speed || 0.4);
    ctx.fillStyle = p.color;
    for (let i = 0; i < Math.min(p.count, 30); i++) {
      const size = Math.max(1, p.size * s * (0.5 + hash(i + 1) * 0.8));
      const y = (((hash(i + 101) - drift * (0.5 + hash(i + 7)) + 1) % 1)) * PH;
      ctx.globalAlpha = f.opacity * (0.35 + hash(i + 201) * 0.6);
      ctx.beginPath();
      ctx.arc(hash(i + 51) * PW - PW / 2, y - PH / 2, size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Draw the whole frame at `time` into a canvas of the given pixel size. */
export function drawFrame(ctx: CanvasRenderingContext2D, project: Project, time: number, images: ImageCache) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const s = W / project.canvas.width;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  paintBackground(ctx, project, W, H, images);
  const layers = [...project.layers].filter(l => l.visible !== false).sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  const cam = cameraAt(project, time);
  if (cam.zoom !== 1) {
    ctx.translate(cam.x * s, cam.y * s);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x * s, -cam.y * s);
  }
  for (const layer of layers) drawLayer(ctx, layer, time, s, images, project.canvas.width, project.canvas.height);
  ctx.restore();
}

/** Best video container this browser can record, MP4 preferred. */
export function pickVideoFormat(): { mime: string; ext: 'mp4' | 'webm' } | null {
  // WebCodecs encoder present: H.264 MP4 export (see encodeVideo).
  if (typeof VideoEncoder !== 'undefined') return { mime: 'video/mp4', ext: 'mp4' };
  return pickRecorderFormat();
}

/** Best container MediaRecorder can capture (real-time fallback). */
function pickRecorderFormat(): { mime: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const options: Array<[string, 'mp4' | 'webm']> = [
    ['video/mp4;codecs=avc1.640028', 'mp4'], ['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'],
    ['video/webm;codecs=vp9', 'webm'], ['video/webm;codecs=vp8', 'webm'], ['video/webm', 'webm'],
  ];
  const hit = options.find(([m]) => MediaRecorder.isTypeSupported(m));
  return hit ? { mime: hit[0], ext: hit[1] } : null;
}

/**
 * Frame-accurate export with WebCodecs: every frame is drawn at its exact timestamp and
 * encoded (H.264 → MP4, else VP9/VP8 → WebM). Faster than real time and unaffected by
 * background tabs. Returns null when the browser has no usable encoder.
 */
async function encodeVideo(
  project: Project,
  opts: { width: number; fps: number; onProgress?: (p: number) => void; signal?: AbortSignal },
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' } | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const mb = await import('mediabunny');
  const width = Math.round(opts.width / 2) * 2;
  const height = Math.round((opts.width * project.canvas.height) / project.canvas.width / 2) * 2;
  const choices: Array<{ codec: 'avc' | 'vp9' | 'vp8'; ext: 'mp4' | 'webm' }> = [
    { codec: 'avc', ext: 'mp4' }, { codec: 'vp9', ext: 'webm' }, { codec: 'vp8', ext: 'webm' },
  ];
  let pick: (typeof choices)[number] | null = null;
  for (const c of choices) {
    if (await mb.canEncodeVideo(c.codec, { width, height })) { pick = c; break; }
  }
  if (!pick) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const images = await loadImages(project);
  await fontsReady();

  const output = new mb.Output({
    format: pick.ext === 'mp4' ? new mb.Mp4OutputFormat() : new mb.WebMOutputFormat(),
    target: new mb.BufferTarget(),
  });
  const source = new mb.CanvasSource(canvas, { codec: pick.codec, bitrate: mb.QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: opts.fps });
  await output.start();

  const frames = Math.max(1, Math.ceil((project.duration / 1000) * opts.fps));
  for (let i = 0; i < frames; i++) {
    if (opts.signal?.aborted) { await output.cancel(); throw new DOMException('Cancelled', 'AbortError'); }
    drawFrame(ctx, project, Math.min(project.duration, (i * 1000) / opts.fps), images);
    await source.add(i / opts.fps, 1 / opts.fps);
    opts.onProgress?.((i + 1) / frames);
  }
  await output.finalize();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error('The encoder produced no data.');
  return { blob: new Blob([buffer], { type: pick.ext === 'mp4' ? 'video/mp4' : 'video/webm' }), ext: pick.ext };
}

/** Video export: WebCodecs when available, otherwise real-time MediaRecorder capture. */
export async function recordVideo(
  project: Project,
  opts: { width: number; fps: number; onProgress?: (p: number) => void; signal?: AbortSignal },
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const encoded = await encodeVideo(project, opts);
  if (encoded) return encoded;
  return recordRealtime(project, opts);
}

/**
 * Fallback: render the project in real time (a 4 s splash takes ~4 s) and capture it with
 * MediaRecorder. Resolves with the encoded file.
 */
async function recordRealtime(
  project: Project,
  opts: { width: number; fps: number; onProgress?: (p: number) => void; signal?: AbortSignal },
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const format = pickRecorderFormat();
  if (!format) throw new Error('This browser cannot record video. Try Chrome, Edge or Safari.');
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(opts.width / 2) * 2;
  canvas.height = Math.round((opts.width * project.canvas.height) / project.canvas.width / 2) * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available.');
  const images = await loadImages(project);
  await fontsReady();
  drawFrame(ctx, project, 0, images);

  const stream = canvas.captureStream(opts.fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: format.mime,
    videoBitsPerSecond: Math.round(canvas.width * canvas.height * opts.fps * 0.15),
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: format.mime.split(';')[0] }));
    recorder.onerror = () => reject(new Error('Recording failed.'));
  });

  recorder.start(100);
  const start = performance.now();
  // Paced with timers rather than requestAnimationFrame: rAF pauses in background tabs
  // (and in headless browsers), which would freeze the export mid-way.
  const frameMs = 1000 / opts.fps;
  await new Promise<void>((resolve, reject) => {
    const step = () => {
      if (opts.signal?.aborted) { recorder.stop(); reject(new DOMException('Cancelled', 'AbortError')); return; }
      const t = performance.now() - start;
      drawFrame(ctx, project, Math.min(t, project.duration), images);
      opts.onProgress?.(Math.min(1, t / project.duration));
      if (t < project.duration + 120) setTimeout(step, Math.max(0, frameMs - ((performance.now() - start) - t)));
      else resolve();
    };
    step();
  });
  recorder.stop();
  stream.getTracks().forEach(tr => tr.stop());
  // Some browsers never fire 'stop' if encoding failed; give up after 8 s instead of hanging.
  const blob = await Promise.race([
    done,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('The browser did not finish encoding the video.')), 8000)),
  ]);
  return { blob, ext: format.ext };
}

/** A PNG still of one moment. */
export async function renderPoster(project: Project, time: number, width = 1080): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * project.canvas.height) / project.canvas.width);
  const ctx = canvas.getContext('2d')!;
  const images = await loadImages(project);
  await fontsReady();
  drawFrame(ctx, project, time, images);
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('PNG failed'))), 'image/png'));
}
