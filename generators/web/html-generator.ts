import type { Project, Layer, TextLayer, ImageLayer, ShapeLayer, ParticleLayer } from '@/types/project';
import { animationRuntimeSource } from '@/lib/engine/animate';
import { cssUrl, cssValue, isSafeAssetUrl, scriptJSON } from '@/lib/validation/safe-values';

/**
 * Generates a standalone HTML page that plays a Project exactly like the editor:
 * static layout in CSS, motion driven by the shared animation engine (embedded).
 * Deterministic — not LLM-generated.
 */
export function generateHTML(project: Project): string {
  const { canvas, duration, layers } = project;

  const layerCSS = layers.map(layer => `
    #${cssId(layer.id)} {
      left: ${Number(layer.position.x)}px; top: ${Number(layer.position.y)}px; z-index: ${Number(layer.zIndex ?? 0)};
      ${layer.size ? `width: ${Number(layer.size.width)}px; height: ${Number(layer.size.height)}px;` : ''}
      ${getTypeStyles(layer)}
    }`).join('\n');

  // Only what the runtime needs, so the page stays small.
  const runtimeLayers = layers
    .filter(l => l.visible !== false)
    .map(l => ({
      id: cssId(l.id), type: l.type, timeline: l.timeline, animation: l.animation,
      opacity: l.opacity, scale: l.scale, rotation: l.rotation, depth: l.depth,
      text: l.type === 'text' ? (l as TextLayer).props.content : undefined,
    }));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHTML(project.name)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Outfit:wght@300;400;500;600;700;800;900&family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Syne:wght@700;800&family=Space+Grotesk:wght@500;700&family=Playfair+Display:wght@600;700&family=Nunito:wght@700;800;900&family=Bebas+Neue&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { height: 100%; }
    body { background: #F2F2F4; overflow: hidden; }
    .stage { width: ${canvas.width}px; height: ${canvas.height}px; position: absolute; left: 50%; top: 50%; overflow: hidden;
      transform: translate(-50%, -50%); transform-origin: center; ${getBackgroundCSS(project)} cursor: pointer; }
    .layer { position: absolute; opacity: 0; transform: translate(-50%, -50%); will-change: transform, opacity, filter; }
${layerCSS}
  </style>
</head>
<body>
  <main class="stage" id="stage" role="img" aria-label="${escapeHTML(project.name)} splash animation" title="Move to look around · click to replay">
    <div id="cam" style="position:absolute;inset:0">
${layers.filter(l => l.visible !== false).map(renderLayerHTML).join('\n')}
    </div>
  </main>
  <script>
${animationRuntimeSource()}
const LAYERS = ${scriptJSON(runtimeLayers)};
const DURATION = ${duration};
const stage = document.getElementById('stage');
const els = LAYERS.map(l => document.getElementById(l.id));
const cam = document.getElementById('cam');
const SCENE = ${scriptJSON({ duration: project.duration, canvas: project.canvas, camera: project.camera })};

// Fit the 1080-wide canvas to the window.
function fit() {
  const s = Math.min(innerWidth / ${canvas.width}, innerHeight / ${canvas.height});
  stage.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
}
addEventListener('resize', fit); fit();

// '#t=1500' freezes the page at that moment (poster frames); '#once' plays a single time.
const frozen = /t=([0-9]+)/.exec(location.hash);
const once = /once/.test(location.hash);
// Interactive parallax: layers with depth follow the pointer, or the phone's tilt.
const pointer = { x: 0, y: 0 };
const target = { x: 0, y: 0 };
addEventListener('pointermove', e => { target.x = (e.clientX / innerWidth - 0.5) * 2; target.y = (e.clientY / innerHeight - 0.5) * 2; });
addEventListener('pointerleave', () => { target.x = 0; target.y = 0; });
addEventListener('deviceorientation', e => {
  if (e.gamma == null || e.beta == null) return;
  target.x = Math.max(-1, Math.min(1, e.gamma / 30));
  target.y = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
});
let t0 = null;
function tick(now) {
  if (t0 === null) t0 = now;
  let t = frozen ? Math.min(+frozen[1], DURATION) : now - t0;
  if (!frozen && t > DURATION) {
    if (once) t = DURATION;
    else { t0 = now + 700; t = 0; } // short pause, then loop
  }
  t = Math.max(0, Math.min(t, DURATION));
  pointer.x += (target.x - pointer.x) * 0.08; // eased follow
  pointer.y += (target.y - pointer.y) * 0.08;
  const c = cameraAt(SCENE, t);
  cam.style.transformOrigin = c.x + 'px ' + c.y + 'px';
  cam.style.transform = c.zoom === 1 ? '' : 'scale(' + c.zoom + ')';
  LAYERS.forEach((l, i) => {
    const el = els[i];
    const f = layerFrame(l, t, pointer);
    if (!f.visible) { el.style.opacity = 0; return; }
    const st = frameStyle(f, 1);
    el.style.opacity = st.opacity;
    el.style.transform = st.transform;
    el.style.filter = st.filter || '';
    el.style.clipPath = st.clipPath || '';
    if (l.text !== undefined) el.textContent = f.chars < 1 ? l.text.slice(0, Math.ceil(l.text.length * f.chars)) : l.text;
  });
  if (!frozen) requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
stage.addEventListener('click', () => { t0 = null; }); // tap to replay
  </script>
</body>
</html>`;
}

function getBackgroundCSS(project: Project): string {
  const bg = project.background;
  if (bg.type === 'solid') return `background: ${cssValue(bg.color, '#000')};`;
  if (bg.type === 'gradient') {
    const stops = bg.stops.map(s => `${cssValue(s.color, '#000')} ${Number(s.position)}%`).join(', ');
    if (bg.direction === 'radial') return `background: radial-gradient(circle, ${stops});`;
    const dir = bg.direction === 'to-bottom' ? 'to bottom' : bg.direction === 'to-right' ? 'to right' : 'to top right';
    return `background: linear-gradient(${dir}, ${stops});`;
  }
  if (bg.type === 'image') return `background: ${cssUrl(bg.src)} center / ${bg.objectFit === 'contain' ? 'contain' : 'cover'} no-repeat;`;
  return 'background: #000;';
}

function getTypeStyles(layer: Layer): string {
  if (layer.type === 'text') {
    const p = (layer as TextLayer).props;
    return `font-family: ${cssValue(p.fontFamily, 'sans-serif')}; font-size: ${Number(p.fontSize)}px; font-weight: ${cssValue(p.fontWeight, '400')}; color: ${cssValue(p.color, '#000')};
      text-align: ${cssValue(p.align, 'center')}; white-space: nowrap;
      ${p.letterSpacing ? `letter-spacing: ${cssValue(p.letterSpacing, '0')}em;` : ''}
      ${p.lineHeight ? `line-height: ${cssValue(p.lineHeight, 'normal')};` : ''}
      ${p.textShadow ? `text-shadow: ${cssValue(p.textShadow, 'none')};` : ''}`;
  }
  if (layer.type === 'shape') {
    const p = (layer as ShapeLayer).props;
    const radius = p.variant === 'circle' ? 'border-radius: 50%;' : p.borderRadius ? `border-radius: ${Number(p.borderRadius)}px;` : '';
    return `background: ${p.variant === 'line' ? 'transparent' : cssValue(p.fill, 'transparent')}; ${radius}
      ${p.stroke ? `border: ${Number(p.strokeWidth || 1)}px solid ${cssValue(p.stroke, 'transparent')};` : ''}`;
  }
  if (layer.type === 'image') {
    const p = (layer as ImageLayer).props;
    return p.brightness ? `filter: brightness(${Number(p.brightness)});` : '';
  }
  return '';
}

function renderLayerHTML(layer: Layer): string {
  const id = cssId(layer.id);
  if (layer.type === 'text') {
    return `    <div class="layer" id="${id}">${escapeHTML((layer as TextLayer).props.content)}</div>`;
  }
  if (layer.type === 'image') {
    const p = (layer as ImageLayer).props;
    return `    <div class="layer" id="${id}"><img src="${isSafeAssetUrl(p.src) ? escapeAttr(p.src) : ''}" alt="${escapeAttr(p.alt || layer.name)}" style="width:100%;height:100%;object-fit:${cssValue(p.objectFit, 'contain')}"></div>`;
  }
  if (layer.type === 'particle') {
    const p = (layer as ParticleLayer).props;
    const w = layer.size?.width || 1080, h = layer.size?.height || 1920;
    const dots = Array.from({ length: Math.min(p.count, 30) }, (_, i) => {
      const r = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
      const size = (p.size * (0.5 + r(i + 1) * 0.8)).toFixed(1);
      return `<i style="position:absolute;left:${(r(i + 51) * w).toFixed(0)}px;top:${(r(i + 101) * h).toFixed(0)}px;width:${size}px;height:${size}px;border-radius:50%;background:${escapeAttr(cssValue(p.color, '#fff'))};opacity:${(0.35 + r(i + 201) * 0.6).toFixed(2)}"></i>`;
    }).join('');
    return `    <div class="layer" id="${id}">${dots}</div>`;
  }
  return `    <div class="layer" id="${id}"></div>`;
}

function cssId(id: string): string {
  return `layer-${id.replace(/[^a-zA-Z0-9]/g, '-')}`;
}

function escapeHTML(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(s: string): string {
  return escapeHTML(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
