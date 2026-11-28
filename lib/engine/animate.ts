import type { Layer } from '@/types/project';

/**
 * RippleOne animation engine — the single source of truth for how a layer looks
 * at a moment in time. Used by the gallery player, the editor preview and both
 * exporters (HTML/React embed the functions' source), so every surface plays the
 * same animation.
 *
 * IMPORTANT: `layerFrame` and `frameStyle` must stay SELF-CONTAINED — no imports,
 * helpers or constants from outside their bodies, no object spread — because the
 * exporters serialise them with Function.prototype.toString().
 */

export interface Frame {
  visible: boolean;
  opacity: number;
  /** Offsets in canvas px (multiply by preview scale). */
  x: number;
  y: number;
  scale: number;
  scaleY: number;
  rotate: number;
  rotateX: number;
  rotateY: number;
  /** Blur radius in canvas px. */
  blur: number;
  /** Percent clipped from the right edge (wipe reveals). */
  clip: number;
  /** Fraction of text characters shown (typewriter). */
  chars: number;
}

/**
 * @param pointer optional viewer pointer / device tilt in [-1, 1]; layers with a
 * `depth` shift against it for parallax (interactive templates).
 */
export function layerFrame(layer: Layer, time: number, pointer?: { x: number; y: number }): Frame {
  const tl = layer.timeline;
  const an = layer.animation || {};
  const start = tl.start;
  const end = tl.start + tl.duration;
  const f: Frame = { visible: false, opacity: 0, x: 0, y: 0, scale: 1, scaleY: 1, rotate: 0, rotateX: 0, rotateY: 0, blur: 0, clip: 0, chars: 1 };
  if (time < start || time > end) return f;
  f.visible = true;

  const curve = (name: string, t: number): number => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    switch (name) {
      case 'linear': return t;
      case 'ease-in': return t * t * t;
      case 'ease-in-out': return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      case 'ease': return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      case 'spring': return 1 - Math.exp(-6.5 * t) * Math.cos(10.5 * t);
      case 'expo': return 1 - Math.pow(2, -10 * t);
      case 'back': { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
      case 'bounce': {
        const n1 = 7.5625, d1 = 2.75;
        if (t < 1 / d1) return n1 * t * t;
        if (t < 2 / d1) { const u = t - 1.5 / d1; return n1 * u * u + 0.75; }
        if (t < 2.5 / d1) { const u = t - 2.25 / d1; return n1 * u * u + 0.9375; }
        const u = t - 2.625 / d1; return n1 * u * u + 0.984375;
      }
      default: return 1 - Math.pow(1 - t, 3); // ease-out
    }
  };

  const base = layer.opacity === undefined || (layer.opacity === 0 && !!an.enter) ? 1 : layer.opacity;
  const enter = an.enter || 'none';
  const enterDur = an.enterDuration || 600;
  // An explicit 0 / 'none' means the layer stays to the very end (e.g. outro panels).
  const exitDur = an.exitDuration === undefined ? 400 : an.exitDuration;
  const elapsed = time - start;
  const timeLeft = end - time;
  const easing = tl.easing || 'ease-out';
  let opacity = base;

  // ---- entrance ----
  if (elapsed < enterDur && enter !== 'none') {
    const p = elapsed / enterDur;
    const fadeIn = curve('ease-out', Math.min(1, p * 1.5));
    opacity = base * fadeIn;
    let e = curve(easing, p);
    switch (enter) {
      case 'scaleFade': f.scale = 0.82 + 0.18 * e; break;
      case 'slideUp': f.y = 40 * (1 - e); break;
      case 'slideDown': f.y = -40 * (1 - e); break;
      case 'slideLeft': f.x = 40 * (1 - e); break;
      case 'slideRight': f.x = -40 * (1 - e); break;
      case 'zoomIn': f.scale = 0.6 + 0.4 * e; break;
      case 'zoomOut': f.scale = 1.3 - 0.3 * e; break;
      case 'glow': f.blur = 18 * (1 - e); break;
      case 'pop': e = curve('back', p); f.scale = 0.3 + 0.7 * e; break;
      case 'rise': e = curve('expo', p); f.y = 90 * (1 - e); f.blur = 12 * (1 - e); break;
      case 'blurIn': e = curve('expo', p); f.blur = 22 * (1 - e); f.scale = 1.06 - 0.06 * e; break;
      case 'drop': e = curve('bounce', p); f.y = -280 * (1 - e); opacity = base * curve('ease-out', Math.min(1, p * 3)); break;
      case 'spinIn': e = curve('back', p); f.rotate = -120 * (1 - e); f.scale = 0.5 + 0.5 * e; break;
      case 'wipe': e = curve('expo', p); f.clip = 100 * (1 - e); opacity = base; break;
      case 'expand': e = curve('expo', p); f.scale = Math.max(0.001, e); break;
      case 'flip': e = curve('back', p); f.rotateX = 75 * (1 - e); f.y = 30 * (1 - e); break;
      case 'flipY': e = curve('back', p); f.rotateY = -90 * (1 - e); break;
      case 'tumble': e = curve('back', p); f.rotateX = 60 * (1 - e); f.rotateY = -70 * (1 - e); f.scale = 0.6 + 0.4 * e; break;
      case 'swing': e = curve('spring', p); f.rotateY = 50 * (1 - e); f.x = -60 * (1 - e); break;
      case 'zoomDepth': e = curve('expo', p); f.scale = 2.6 - 1.6 * e; f.blur = 16 * (1 - e); break;
      // Full off-screen slides (colour blocks, ribbons) — no fade, the shape travels in.
      case 'enterLeft': e = curve('expo', p); f.x = -1200 * (1 - e); opacity = base; break;
      case 'enterRight': e = curve('expo', p); f.x = 1200 * (1 - e); opacity = base; break;
      case 'enterUp': e = curve('expo', p); f.y = 2000 * (1 - e); opacity = base; break;
      case 'enterDown': e = curve('expo', p); f.y = -2000 * (1 - e); opacity = base; break;
      case 'stamp': e = curve('back', p); f.scale = 1.8 - 0.8 * e; f.rotate = -10 * (1 - e); opacity = base * curve('ease-out', Math.min(1, p * 4)); break;
      case 'grow': e = curve('back', p); f.scaleY = Math.max(0.001, e); break;
      case 'typewriter': f.chars = p; opacity = base; break;
      case 'glitch':
        f.x = Math.sin(elapsed * 0.9) * 14 * (1 - p);
        f.y = Math.cos(elapsed * 1.3) * 4 * (1 - p);
        opacity = p < 0.8 && Math.floor(elapsed / 60) % 3 === 0 ? base * 0.3 : base;
        break;
    }
  }

  // ---- idle loop ----
  const idle = an.idle;
  if (idle) {
    const per = an.idlePeriod || 2400;
    const local = elapsed + (an.idlePhase || 0);
    const w = (2 * Math.PI * local) / per;
    const ramp = Math.min(1, Math.max(0, (elapsed - enterDur * 0.6) / 500));
    const amt = an.idleAmount;
    switch (idle) {
      case 'float': f.y += Math.sin(w) * (amt === undefined ? 10 : amt) * ramp; break;
      case 'breathe': f.scale *= 1 + (amt === undefined ? 0.035 : amt) * Math.sin(w) * ramp; break;
      case 'spin': f.rotate += (360 * local) / per; break;
      case 'sway': f.rotate += (amt === undefined ? 6 : amt) * Math.sin(w) * ramp; break;
      case 'shimmer': opacity *= 1 - (amt === undefined ? 0.35 : amt) * (0.5 + 0.5 * Math.sin(w)) * ramp; break;
      case 'bounce': f.scaleY *= 1 - (amt === undefined ? 0.45 : amt) * (0.5 + 0.5 * Math.sin(w)) * ramp; break;
      case 'ripple': {
        const k = (((local % per) + per) % per) / per;
        f.scale *= 1 + (amt === undefined ? 0.55 : amt) * k;
        opacity *= 1 - k;
        break;
      }
      case 'orbit': {
        const r = amt === undefined ? 125 : amt;
        f.x += Math.cos(w) * r;
        // idleSquash < 1 flattens the orbit into a tilted ellipse (3D look); size follows depth.
        const squash = an.idleSquash === undefined ? 1 : an.idleSquash;
        f.y += Math.sin(w) * r * squash;
        if (squash < 1) f.scale *= 1 + 0.25 * Math.sin(w);
        break;
      }
      case 'spin3d': f.rotateY += (360 * local) / per; break;
      case 'tilt':
        f.rotateX += (amt === undefined ? 10 : amt) * Math.sin(w) * ramp;
        f.rotateY += (amt === undefined ? 10 : amt) * Math.cos(w) * ramp;
        break;
    }
  }

  // ---- exit ----
  if (timeLeft < exitDur && an.exit !== 'none') {
    const exit = an.exit || 'fade';
    const k = 1 - timeLeft / exitDur;
    const q = curve('ease-in', k);
    // Scene transitions move whole panels off-screen without fading them.
    const s = curve('ease-in-out', k);
    switch (exit) {
      case 'shrink': f.scale *= Math.max(0.001, 1 - curve('ease-in', k)); break;
      case 'clearUp': f.y -= 2000 * s; break;
      case 'clearDown': f.y += 2000 * s; break;
      case 'clearLeft': f.x -= 1100 * s; break;
      case 'clearRight': f.x += 1100 * s; break;
      case 'zoomThrough': f.scale *= 1 + 9 * q * q; opacity *= 1 - q; break;
      case 'recede': f.scale *= 1 - 0.3 * q; opacity *= 1 - q; break;
      default:
        opacity *= 1 - q;
        if (exit === 'zoomOut' || exit === 'expand') f.scale *= 1 + 0.12 * q;
        else if (exit === 'slideUp') f.y -= 40 * q;
        else if (exit === 'blurIn' || exit === 'glow') f.blur += 12 * q;
    }
  }

  // Parallax: nearer layers (depth > 0) move with the pointer, farther ones against it.
  if (pointer && layer.depth) {
    f.x += pointer.x * layer.depth * 45;
    f.y += pointer.y * layer.depth * 45;
    f.rotateY += pointer.x * layer.depth * 8;
    f.rotateX -= pointer.y * layer.depth * 8;
  }
  f.scale *= layer.scale === undefined ? 1 : layer.scale;
  f.rotate += layer.rotation || 0;
  f.opacity = Math.max(0, Math.min(1, opacity));
  return f;
}

/** CSS for a frame at a preview scale. Rounded so server and client renders match. */
export function frameStyle(f: Frame, s: number): { opacity: number; transform: string; filter?: string; clipPath?: string } {
  const r = (v: number) => Math.round(v * 1000) / 1000;
  let transform = 'translate(-50%, -50%)';
  if (f.x || f.y) transform += ' translate(' + r(f.x * s) + 'px, ' + r(f.y * s) + 'px)';
  if (f.rotateX || f.rotateY) {
    transform += ' perspective(' + r(900 * s) + 'px)';
    if (f.rotateX) transform += ' rotateX(' + r(f.rotateX) + 'deg)';
    if (f.rotateY) transform += ' rotateY(' + r(f.rotateY) + 'deg)';
  }
  if (f.rotate) transform += ' rotate(' + r(f.rotate) + 'deg)';
  if (f.scale !== 1 || f.scaleY !== 1) transform += ' scale(' + r(f.scale) + ', ' + r(f.scale * f.scaleY) + ')';
  const out: { opacity: number; transform: string; filter?: string; clipPath?: string } = { opacity: r(f.opacity), transform: transform };
  if (f.blur > 0.05) out.filter = 'blur(' + r(f.blur * s) + 'px)';
  if (f.clip > 0.05) out.clipPath = 'inset(0 ' + r(f.clip) + '% 0 0)';
  return out;
}

/**
 * Whole-scene camera zoom at `time` (SELF-CONTAINED, serialised into exports).
 * Eases from `startZoom` to 1 after `delay` (zoom in / pull back on reveal), drifts slowly
 * while the splash holds, then eases to `endZoom` at the end (punch in / recede out).
 */
export function cameraAt(
  project: { duration: number; canvas: { width: number; height: number }; camera?: { startZoom?: number; endZoom?: number; inDuration?: number; outDuration?: number; drift?: number; delay?: number; focus?: { x: number; y: number } } },
  time: number,
): { zoom: number; x: number; y: number } {
  const c = project.camera;
  const fx = c && c.focus ? c.focus.x : project.canvas.width / 2;
  const fy = c && c.focus ? c.focus.y : project.canvas.height / 2;
  if (!c) return { zoom: 1, x: fx, y: fy };
  const D = project.duration;
  const delay = c.delay || 0;
  const inD = c.inDuration || 1200;
  const outD = c.outDuration || 700;
  const start = c.startZoom === undefined ? 1 : c.startZoom;
  const end = c.endZoom === undefined ? 1 : c.endZoom;
  const drift = c.drift || 0;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const expo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  let z: number;
  if (time < delay) z = start;
  else if (time < delay + inD) z = start + (1 - start) * expo((time - delay) / inD);
  else z = 1;
  const holdStart = delay + inD, holdEnd = D - outD;
  if (time > holdStart) z *= 1 + drift * clamp((time - holdStart) / Math.max(1, holdEnd - holdStart));
  if (time > holdEnd) {
    const q = clamp((time - holdEnd) / outD);
    const held = 1 + drift;
    z = held + (end - held) * q * q * q;
  }
  return { zoom: Math.round(z * 10000) / 10000, x: fx, y: fy };
}

/** Source of the runtime, for embedding in exported HTML/React code. */
export function animationRuntimeSource(): string {
  // All three functions are self-contained (see note at the top), so their source runs standalone.
  return `const layerFrame = (${layerFrame.toString()});\nconst frameStyle = (${frameStyle.toString()});\nconst cameraAt = (${cameraAt.toString()});`;
}
