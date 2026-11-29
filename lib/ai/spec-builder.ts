import type {
  AnimationType, Background, EasingType, ImageLayer, Layer, LayerAnimation, Project, ShapeLayer, TextLayer, ParticleLayer,
} from '@/types/project';
import type { SplashSpec } from './splash-spec';
import { appIconArt, glyphArt, mix, patternArt } from '@/lib/graphics/splash-art';
import { archArt, blobArt, LETTER_STROKES, mascotArt, metalBadgeArt, ribbonArt, swooshArt } from '@/lib/graphics/brand-art';
import { hueShift } from '@/lib/graphics/palette';
import {
  balloonArt, bladeArt, brickArt, brushArt, clockHandArt, discArt, ecgArt, liquidArt, neonRectArt, PIXEL_FONT, radarSweepArt, warpArt, waveformArt,
} from '@/lib/graphics/scene-art';
import type { IconName } from '@/lib/graphics/icon-data';
import {
  coinArt, extrudedIconArt, glassArt, object3dArt, orbitPathArt, planetArt, shadowArt, sphereArt, type Object3D,
} from '@/lib/graphics/art3d';

/**
 * Deterministic layout engine: SplashSpec -> Project.
 * All spacing, sizing, timing and contrast decisions live here,
 * so every generated splash is well-composed regardless of model quality.
 * Only primitives every renderer supports (text, shape, image, particle) are used;
 * graphics are SVG data URIs from lib/graphics/splash-art.ts.
 */

const W = 1080;
const H = 1920;
const CX = W / 2;

// ---------- colour helpers ----------
function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
function alpha(hex: string, a: number): string {
  if (!hex.startsWith('#')) return hex;
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
/** Return `preferred` if readable on bg, else the best of white/near-black. */
function readable(preferred: string, bg: string, min = 4.5): string {
  if (contrast(preferred, bg) >= min) return preferred;
  return contrast('#FFFFFF', bg) >= contrast('#0B1020', bg) ? '#FFFFFF' : '#0B1020';
}

// ---------- typography ----------
/**
 * `em` is the average glyph width (in em) used to fit titles on screen. 0.62 suits most faces;
 * Syne 800 (~0.95 measured) and upper-case Georgia (~0.74) run much wider and overflowed with it.
 */
const FONTS: Record<SplashSpec['typography'], { family: string; weight: number; spacing: number; upper: boolean; em: number }> = {
  geometric: { family: 'Outfit, sans-serif', weight: 800, spacing: 0.06, upper: false, em: 0.62 },
  clean:     { family: 'Inter, sans-serif', weight: 700, spacing: 0.02, upper: false, em: 0.62 },
  serif:     { family: 'Georgia, "Times New Roman", serif', weight: 600, spacing: 0.12, upper: true, em: 0.76 },
  mono:      { family: '"JetBrains Mono", monospace', weight: 500, spacing: 0.14, upper: true, em: 0.62 },
  display:   { family: 'Syne, sans-serif', weight: 800, spacing: 0.01, upper: false, em: 1 },
  grotesk:   { family: '"Space Grotesk", sans-serif', weight: 700, spacing: -0.01, upper: false, em: 0.62 },
  elegant:   { family: '"Playfair Display", Georgia, serif', weight: 700, spacing: 0.01, upper: false, em: 0.62 },
  rounded:   { family: 'Nunito, sans-serif', weight: 900, spacing: 0.01, upper: false, em: 0.62 },
  condensed: { family: '"Bebas Neue", Impact, sans-serif', weight: 400, spacing: 0.06, upper: true, em: 0.62 },
};

// ---------- motion ----------
interface MotionPreset {
  emblem: AnimationType; title: AnimationType; tagline: AnimationType;
  enterMs: number; stagger: number; easing: EasingType;
}
const MOTION: Record<SplashSpec['motion'], MotionPreset> = {
  calm:     { emblem: 'blurIn', title: 'rise',   tagline: 'blurIn',     enterMs: 950,  stagger: 260, easing: 'ease-out' },
  snappy:   { emblem: 'pop',    title: 'rise',   tagline: 'rise',       enterMs: 700,  stagger: 150, easing: 'spring' },
  dramatic: { emblem: 'expand', title: 'blurIn', tagline: 'rise',       enterMs: 1150, stagger: 300, easing: 'ease-in-out' },
  glitch:   { emblem: 'glitch', title: 'glitch', tagline: 'typewriter', enterMs: 650,  stagger: 200, easing: 'linear' },
};
type Idle = Pick<LayerAnimation, 'idle' | 'idlePeriod' | 'idlePhase' | 'idleAmount' | 'idleSquash'>;

/** Layouts that draw the standard badge/ring/orb emblem above the name. */
const EMBLEM_LAYOUTS = new Set<SplashSpec['layout']>(['emblem', 'orbit', 'neon', 'grid', 'confetti']);

/** Hand-placed confetti (x, y, size, round?) kept clear of the central text band. */
const CONFETTI: Array<[number, number, number, boolean]> = [
  [170, 260, 26, true], [880, 220, 22, false], [330, 430, 16, false], [770, 470, 30, true],
  [120, 640, 18, false], [960, 650, 22, true], [540, 300, 14, true], [650, 170, 18, false],
  [260, 1390, 24, true], [860, 1370, 18, false], [150, 1550, 16, true], [960, 1570, 28, false],
  [420, 1510, 14, false], [690, 1490, 20, true], [80, 1040, 14, true], [1000, 990, 16, false],
];
const BAR_HEIGHTS = [110, 200, 150, 290, 170, 240, 120];

/** Backdrop layers that would otherwise swallow clicks on the canvas. */
const LOCKED_NAMES = new Set(['Background Art', 'Ambient Particles', 'Brick Wall', 'Warp Streaks', 'Grid Line', 'Light Line']);

/** Camera presets (zoom 1 = framed normally). */
const CAMERA_PRESETS = {
  zoomIn: { startZoom: 0.72, endZoom: 1.45, drift: 0.03, inDuration: 1300, outDuration: 650 },
  zoomOut: { startZoom: 1.8, endZoom: 0.8, drift: -0.02, inDuration: 1400, outDuration: 650 },
  push: { startZoom: 1, endZoom: 1.7, drift: 0.07, inDuration: 600, outDuration: 600 },
  pull: { startZoom: 1.35, endZoom: 0.88, drift: -0.05, inDuration: 1200, outDuration: 650 },
} as const;

/** Default parallax depth by layer name (interactive playback). Intro layers stay fixed. */
const DEPTH_BY_NAME: Record<string, number> = {
  'Background Art': -0.5, 'Ambient Particles': -0.8, 'Halo': -0.2, 'Grid Line': -0.3, 'Confetti': 0.7,
  'App Icon': 0.6, 'Icon': 0.5, '3D Icon': 0.6, 'Monogram Badge': 0.5, 'Monogram': 0.55, 'Orb': 0.5, 'Ring': 0.4,
  'Brand Name': 0.25, 'Tagline': 0.15, 'Burst': -0.3, 'Sun': -0.2, 'Sun Glow': -0.35, 'Photo Card': 0.4, 'Photo': 0.4,
  'Card': 0.35, 'Card Shadow': 0.1, 'Map Card': -0.1, 'Chart Card': -0.1, 'Object': 0.45, 'Pulse Ring 1': -0.2,
  'Pulse Ring 2': -0.25, 'Pulse Ring 3': -0.3, 'Message 1': 0.3, 'Message 2': 0.45, 'Message 3': 0.3, 'Service Tile': 0.3,
};

let seq = 0;
const uid = (name: string) => `gen-${name}-${(++seq).toString(36)}`;

export function buildProjectFromSpec(spec: SplashSpec, prompt = ''): Project {
  seq = 0;
  const { palette, layout } = spec;
  const dark = luminance(palette.background) < 0.35;
  const font = FONTS[layout === 'editorial' ? 'serif' : spec.typography];
  const motion = MOTION[spec.motion];
  /** Opening scene length; the main composition starts as it clears. */
  const intro = spec.transition === 'none' ? 0 : 1100;
  const outroMs = spec.outro === 'none' ? 0 : 650;
  const duration = Math.round(spec.durationMs / 100) * 100 + intro + (outroMs ? 300 : 0);
  const exitMs = 320;

  const textColor = readable(palette.text, palette.background);
  /** Large display type (≥ 48px) only needs 3:1 contrast — lets white-on-brand-colour titles through. */
  const displayColor = readable(palette.text, palette.background, 3);
  const primary = contrast(palette.primary, palette.background) < 1.6
    ? (dark ? '#FFFFFF' : '#0B1020')
    : palette.primary;
  const accentText = readable(palette.accent, palette.background, 3);

  const layers: Layer[] = [];
  let t = 150 + intro; // running start time

  const timeline = (start: number) => ({
    start, duration: Math.max(400, duration - start), easing: motion.easing,
  });
  const anim = (enter: AnimationType, enterDuration = motion.enterMs) => ({
    enter, enterDuration, exit: 'expand' as AnimationType, exitDuration: exitMs,
  });
  const shape = (
    key: string, name: string, x: number, y: number, w: number, h: number,
    start: number, enter: AnimationType, props: ShapeLayer['props'], opacity?: number, enterMs?: number,
  ) => {
    layers.push({
      id: uid(key), name, type: 'shape', position: { x, y }, size: { width: w, height: h }, opacity,
      timeline: timeline(start), animation: anim(enter, enterMs), props,
    } as ShapeLayer);
  };
  /** Give the most recently added layer a continuous idle motion. */
  const idleLast = (idle: Idle) => { Object.assign(layers[layers.length - 1].animation!, idle); };
  const text = (
    key: string, name: string, y: number, start: number, enter: AnimationType,
    props: Partial<TextLayer['props']> & { content: string; fontSize: number }, opacity?: number, enterMs?: number,
  ) => {
    layers.push({
      id: uid(key), name, type: 'text', position: { x: CX, y }, opacity,
      timeline: timeline(start), animation: anim(enter, enterMs),
      props: {
        fontFamily: font.family, fontWeight: font.weight, color: textColor, align: 'center', ...props,
      },
    } as TextLayer);
  };

  const image = (
    key: string, name: string, x: number, y: number, w: number, h: number,
    start: number, enter: AnimationType, src: string, opacity?: number, enterMs?: number, fit: 'contain' | 'cover' = 'contain',
  ) => {
    layers.push({
      id: uid(key), name, type: 'image', position: { x, y }, size: { width: w, height: h }, opacity,
      timeline: timeline(start), animation: anim(enter, enterMs),
      props: { src, alt: name, objectFit: fit },
    } as ImageLayer);
  };
  /** Glossy app-icon tile; the tile body sits 16/512 above the image centre, so callers nudge y. */
  const appIcon = (x: number, y: number, size: number, start: number, enter: AnimationType, shapeKind: 'squircle' | 'circle') => {
    if (!spec.icon) return;
    image('app-icon', 'App Icon', x, y + size * 0.031, size, size, start, enter, appIconArt(spec.icon, {
      shape: shapeKind, from: palette.primary, to: mix(palette.primary, palette.accent, 0.55),
      fg: readable('#FFFFFF', palette.primary, 2.2),
    }));
    idleLast({ idle: 'float', idleAmount: 8, idlePeriod: 3200 });
  };
  const glyph = (x: number, y: number, size: number, start: number, enter: AnimationType, color: string) => {
    if (spec.icon) image('glyph', 'Icon', x, y, size, size, start, enter, glyphArt(spec.icon, color));
  };

  /** Any icon as a single-colour object. */
  const iconImg = (icon: IconName, x: number, y: number, size: number, start: number, enter: AnimationType, color: string, opacity?: number) =>
    image('object', 'Object', x, y, size, size, start, enter, glyphArt(icon, color), opacity);
  /** A thick, glossy 3D app icon (uses the monogram letter when no icon is set). */
  const icon3d = (x: number, y: number, size: number, start: number, enter: AnimationType, enterMs?: number) => {
    image('icon3d', '3D Icon', x, y + size * 0.02, size, size * (540 / 512), start, enter, extrudedIconArt(spec.icon, {
      from: palette.primary, to: mix(palette.primary, palette.accent, 0.55),
      fg: readable('#FFFFFF', palette.primary, 2.2), letter: letters,
    }), undefined, enterMs);
  };
  const shadow = (x: number, y: number, w: number, start: number, opacity = 0.9) => {
    image('shadow', 'Shadow', x, y, w, w / 4, start, 'expand', shadowArt(), opacity, 900);
    idleLast({ idle: 'breathe', idleAmount: 0.06, idlePeriod: 3200 });
  };
  const tone = (i: number) => [palette.primary, palette.accent, mix(palette.primary, '#FFFFFF', 0.35)][i % 3];
  /** Rotate the most recently added layer (static tilt). */
  const tiltLast = (deg: number) => { layers[layers.length - 1].rotation = deg; };
  /** Soft panel colour that sits on the background (cards, tiles, bubbles). */
  const panel = dark ? 'rgba(255, 255, 255, 0.08)' : mix(palette.background, textColor, 0.06);
  const panelInk = dark ? 'rgba(255, 255, 255, 0.32)' : alpha(textColor, 0.22);

  const name = font.upper ? spec.appName.toUpperCase() : spec.appName;
  const letters = (spec.monogram || spec.appName.replace(/[^A-Za-z0-9]/g, '').slice(0, 1) || 'A').toUpperCase();
  // Glyph width (font.em) plus tracking; keeps long or widely-spaced names inside the screen.
  const fit = (cap: number, width = 960) => Math.round(Math.max(44, Math.min(cap, width / (name.length * (font.em + font.spacing)))));

  // Defaults; layouts below override what they need.
  let titleSize = fit(layout === 'wordmark' ? 150 : layout === 'pop' ? 170 : layout === 'echo' ? 132 : 104);
  let titleY = 930;
  // Neon tints the name with the primary colour only if it reads on both gradient ends.
  const neonTint = Math.min(contrast(primary, palette.background), contrast(primary, palette.backgroundEnd)) >= 4.5;
  let titleColor = layout === 'neon' && neonTint ? primary : displayColor;
  let titleEnter = motion.title;
  let taglineY: number | null = null;
  let loaderY = 1680;
  let footerBg = palette.background;
  let skipTitle = false, skipTagline = false;
  let taglineColor: string | null = null;
  let titleShadow: string | undefined;
  const divider = layout === 'editorial' || layout === 'wordmark' || layout === 'frame';

  // ---- background artwork ----
  const art = patternArt(spec.pattern, { primary: palette.primary, accent: palette.accent, text: textColor, dark, icon: spec.icon });
  if (art) image('pattern', 'Background Art', CX, H / 2, W, H, 0, 'fade', art, 1, 1100, 'cover');

  // ---- ambient particles (neon / explicit) ----
  if (spec.particles || layout === 'neon') {
    layers.push({
      id: uid('particles'), name: 'Ambient Particles', type: 'particle',
      position: { x: CX, y: H / 2 }, size: { width: W, height: H }, opacity: 0.55,
      timeline: timeline(0), animation: anim('fade', 1200),
      props: { count: 28, color: palette.accent, size: 4, spread: 0.9, speed: 0.4, type: 'sparkle' },
    } as ParticleLayer);
  }

  // ---- backdrop decorations (drawn behind the emblem) ----
  if (layout === 'grid') {
    const lineColor = alpha(textColor, dark ? 0.08 : 0.07);
    [-2, -1, 0, 1, 2].forEach(k =>
      shape('grid-v', 'Grid Line', CX + k * 180, H / 2, 2, H, 0, 'fade', { variant: 'rect', fill: lineColor }, 1, 900));
    for (let k = 1; k <= 11; k++) {
      shape('grid-h', 'Grid Line', CX, k * 160, W, 2, 0, 'fade', { variant: 'rect', fill: lineColor }, 1, 900);
    }
  }
  if (layout === 'confetti') {
    const colours = [palette.primary, palette.accent, alpha(textColor, 0.5)];
    CONFETTI.forEach(([x, y, size, round], i) =>
      shape('confetti', 'Confetti', x, y, size, round ? size : Math.round(size * 0.55),
        t + i * 45, i % 3 === 0 ? 'pop' : 'drop',
        { variant: round ? 'circle' : 'rect', fill: colours[i % 3], borderRadius: 4 }, 0.9, 700));
    layers.slice(-CONFETTI.length).forEach((l, i) =>
      Object.assign(l.animation!, i % 2
        ? { idle: 'sway', idleAmount: 18, idlePeriod: 1600 + i * 90, idlePhase: i * 200 }
        : { idle: 'float', idleAmount: 12, idlePeriod: 2200 + i * 70, idlePhase: i * 150 }));
  }

  // ---- standard emblem ----
  if (EMBLEM_LAYOUTS.has(layout) && spec.emblem !== 'none') {
    const emblemY = 800;
    shape('halo', 'Halo', CX, emblemY, 380, 380, t, 'scaleFade',
      { variant: 'circle', fill: palette.accent }, dark ? 0.22 : 0.14, motion.enterMs + 300);
    idleLast({ idle: 'breathe', idleAmount: 0.07, idlePeriod: 2800 });

    const ringed = spec.emblem === 'ring' || layout === 'orbit';
    if (ringed) {
      shape('ring', 'Ring', CX, emblemY, 250, 250, t + 100, motion.emblem,
        { variant: 'circle', fill: 'transparent', stroke: primary, strokeWidth: 10 });
      if (layout === 'orbit') {
        shape('satellite', 'Orbit Dot', CX, emblemY, 34, 34, t + motion.stagger * 2, 'pop',
          { variant: 'circle', fill: palette.accent }, undefined, 500);
        idleLast({ idle: 'orbit', idleAmount: 125, idlePeriod: 2600, idlePhase: -650 });
      }
      glyph(CX, emblemY, 120, t + 250, 'pop', primary);
    } else if (spec.icon) {
      appIcon(CX, emblemY, 310, t + 100, motion.emblem, spec.emblem === 'orb' ? 'circle' : 'squircle');
    }
    if (spec.icon) {
      // icon replaces the orb / monogram below
    } else if (spec.emblem === 'orb' || (spec.emblem !== 'ring' && layout === 'neon')) {
      shape('orb', 'Orb', CX, emblemY, 200, 200, t + 100, motion.emblem, { variant: 'circle', fill: primary });
    }
    if (spec.emblem === 'monogram' && !spec.icon) {
      if (layout === 'grid') {
        shape('badge', 'Monogram Badge', CX, emblemY, 220, 220, t + 100, motion.emblem,
          { variant: 'rect', fill: 'transparent', stroke: primary, strokeWidth: 6, borderRadius: 24 });
      } else {
        shape('badge', 'Monogram Badge', CX, emblemY, 220, 220, t + 100, motion.emblem,
          { variant: 'rect', fill: primary, borderRadius: 60 });
      }
      text('monogram', 'Monogram', emblemY, t + 250, 'pop', {
        content: letters, fontSize: letters.length > 1 ? 92 : 120, fontWeight: 800,
        color: layout === 'grid' ? primary : readable(palette.background, primary, 3),
      });
    }
    titleY = 1030;
    t += motion.stagger + 250;
  }

  // ---- layout-specific hero compositions ----
  switch (layout) {
    case 'pulse': {
      const cy = 800;
      [0, 1, 2].forEach(i => {
        shape('pulse', `Pulse Ring ${i + 1}`, CX, cy, 300, 300, t + i * 160, 'expand',
          { variant: 'circle', fill: 'transparent', stroke: palette.accent, strokeWidth: 4 }, 0.7, 600);
        idleLast({ idle: 'ripple', idleAmount: 1.1, idlePeriod: 2400, idlePhase: i * 800 });
      });
      if (spec.icon) {
        appIcon(CX, cy, 250, t, motion.emblem, 'circle');
      } else {
        shape('core', 'Core Dot', CX, cy, 170, 170, t, motion.emblem, { variant: 'circle', fill: primary });
        idleLast({ idle: 'breathe', idleAmount: 0.05, idlePeriod: 2400 });
      }
      if (spec.emblem === 'monogram' && !spec.icon) {
        text('monogram', 'Monogram', cy, t + 200, 'pop', {
          content: letters, fontSize: letters.length > 1 ? 64 : 84, fontWeight: 800,
          color: readable(palette.background, primary, 3),
        });
      }
      titleY = 1190;
      t += 3 * 160 + 120;
      break;
    }
    case 'pop': {
      shape('burst', 'Burst', CX, 900, 980, 980, intro, 'expand',
        { variant: 'circle', fill: palette.accent }, dark ? 0.12 : 0.18, 1000);
      idleLast({ idle: 'breathe', idleAmount: 0.05, idlePeriod: 3000 });
      titleY = 900;
      if (spec.icon) {
        appIcon(CX, 650, 260, t, motion.emblem, 'squircle');
        titleY = 940;
      }
      if (spec.motion !== 'glitch') titleEnter = 'pop';
      break;
    }
    case 'card': {
      const cardY = 860, cw = 800, ch = 500;
      const cardFill = palette.primary;
      shape('card-back', 'Card Shadow', CX, cardY - 44, cw - 80, ch, t + 200, 'rise',
        { variant: 'rect', fill: palette.accent, borderRadius: 56 }, 0.35);
      shape('card', 'Card', CX, cardY, cw, ch, t, spec.motion === 'glitch' ? 'glitch' : 'flip',
        { variant: 'rect', fill: cardFill, borderRadius: 56 }, undefined, 900);
      if (spec.emblem === 'monogram') {
        shape('chip', 'Card Chip', CX - cw / 2 + 120, cardY - ch / 2 + 120, 96, 70, t + 320, 'fade',
          { variant: 'rect', fill: palette.accent, borderRadius: 14 }, 0.9);
      } else if (spec.emblem === 'ring') {
        [-1, 1].forEach(side =>
          shape('notch', 'Ticket Notch', CX + side * cw / 2, cardY, 96, 96, t + 120, 'fade',
            { variant: 'circle', fill: palette.background }));
      }
      if (spec.icon) {
        glyph(CX + cw / 2 - 110, cardY - ch / 2 + 110, 88, t + 360, 'fade', alpha(readable(palette.text, cardFill), 0.9));
      } else if (spec.emblem === 'orb') {
        shape('badge-dot', 'Card Badge', CX + cw / 2 - 100, cardY - ch / 2 + 100, 56, 56, t + 320, 'zoomIn',
          { variant: 'circle', fill: palette.accent });
      }
      titleY = cardY + 20;
      titleSize = Math.round(Math.max(52, Math.min(96, 640 / (name.length * font.em))));
      titleColor = readable(palette.text, cardFill);
      taglineY = cardY + ch / 2 + 110;
      t += motion.stagger + 300;
      break;
    }
    case 'bars': {
      const barW = 30, gap = 24;
      const x0 = CX - ((BAR_HEIGHTS.length - 1) * (barW + gap)) / 2;
      BAR_HEIGHTS.forEach((h, i) => {
        shape('bar', `Bar ${i + 1}`, x0 + i * (barW + gap), 800, barW, h, t + i * 70, 'grow',
          { variant: 'rect', fill: i % 2 ? palette.accent : primary, borderRadius: barW / 2 }, undefined, 600);
        idleLast({ idle: 'bounce', idleAmount: 0.55, idlePeriod: 640 + (i % 3) * 170, idlePhase: i * 130 });
      });
      titleY = 1080;
      t += BAR_HEIGHTS.length * 70 + 120;
      break;
    }
    case 'frame': {
      shape('frame-outer', 'Frame', CX, H / 2, 940, 1780, intro, 'wipe',
        { variant: 'rect', fill: 'transparent', stroke: palette.accent, strokeWidth: 3, borderRadius: 6 }, 0.75, 900);
      shape('frame-inner', 'Inner Frame', CX, H / 2, 900, 1740, intro + 200, 'wipe',
        { variant: 'rect', fill: 'transparent', stroke: palette.accent, strokeWidth: 1, borderRadius: 4 }, 0.4, 900);
      if (spec.emblem === 'monogram') {
        text('monogram', 'Monogram', 720, t, 'fade', {
          content: letters, fontSize: 64, fontWeight: 500, color: accentText,
          fontFamily: 'Georgia, "Times New Roman", serif', letterSpacing: 0.1,
        });
      } else if (spec.icon) {
        glyph(CX, 730, 96, t, 'blurIn', accentText);
      } else {
        shape('ornament', 'Ornament', CX, 770, 16, 16, t, 'scaleFade', { variant: 'circle', fill: palette.accent });
      }
      titleY = 900;
      t += motion.stagger;
      break;
    }
    case 'echo': {
      const gap = Math.round(titleSize * 0.95);
      [-2, -1, 1, 2].forEach(k => {
        text('echo', 'Echo Copy', 940 + k * gap, t + Math.abs(k) * 140, 'blurIn', {
          content: name, fontSize: titleSize, letterSpacing: font.spacing, color: primary,
        }, Math.abs(k) === 1 ? 0.22 : 0.08, 900);
        idleLast({ idle: 'shimmer', idleAmount: 0.6, idlePeriod: 1800, idlePhase: Math.abs(k) * 450 });
      });
      titleY = 940;
      taglineY = 940 + 2 * gap + Math.round(titleSize * 0.55) + 50;
      break;
    }
    case 'horizon': {
      const sunY = 1540;
      shape('sun-glow', 'Sun Glow', CX, sunY, 1240, 1240, t + 300, 'expand',
        { variant: 'circle', fill: palette.accent }, 0.18, motion.enterMs + 600);
      idleLast({ idle: 'breathe', idleAmount: 0.04, idlePeriod: 3200 });
      shape('sun', 'Sun', CX, sunY, 1000, 1000, t, 'rise',
        { variant: 'circle', fill: palette.primary }, undefined, motion.enterMs + 500);
      glyph(CX, 1250, 150, t + motion.enterMs, 'pop', alpha(readable('#FFFFFF', palette.primary, 2), 0.92));
      titleY = 680;
      loaderY = 950;
      footerBg = palette.primary;
      t += motion.stagger;
      break;
    }
    case 'chat': {
      if (spec.icon) appIcon(CX, 300, 170, t, motion.emblem, 'squircle');
      const bubbles: Array<[number, number, number, boolean]> = [
        [430, 540, 520, false], [650, 700, 480, true], [450, 860, 540, false],
      ];
      bubbles.forEach(([x, y, w, mine], i) => {
        const st = t + 200 + i * 260;
        const fill = mine ? palette.primary : panel;
        const ink = mine ? alpha(readable('#FFFFFF', palette.primary, 2.5), 0.7) : panelInk;
        if (!mine) shape('avatar', 'Avatar', 110, y + 26, 72, 72, st, 'pop', { variant: 'circle', fill: palette.accent }, 0.9);
        shape('bubble', `Message ${i + 1}`, x, y, w, 120, st, 'pop', { variant: 'rect', fill, borderRadius: 44 }, undefined, 600);
        const lw = w - 100;
        shape('line', 'Text Line', x, y - 16, lw, 14, st + 180, 'wipe', { variant: 'rect', fill: ink, borderRadius: 7 }, undefined, 500);
        shape('line', 'Text Line', x - lw * 0.2, y + 18, lw * 0.6, 14, st + 260, 'wipe', { variant: 'rect', fill: ink, borderRadius: 7 }, undefined, 500);
      });
      const ty = t + 200 + 3 * 260;
      shape('avatar', 'Avatar', 110, 1036, 72, 72, ty, 'pop', { variant: 'circle', fill: palette.accent }, 0.9);
      shape('typing', 'Typing Bubble', 260, 1010, 170, 86, ty, 'pop', { variant: 'rect', fill: panel, borderRadius: 43 });
      [-40, 0, 40].forEach((dx, i) => {
        shape('typing-dot', 'Typing Dot', 260 + dx, 1010, 16, 16, ty + 150, 'pop', { variant: 'circle', fill: dark ? '#FFFFFF' : textColor }, 0.45, 300);
        idleLast({ idle: 'float', idleAmount: 6, idlePeriod: 900, idlePhase: -i * 160 });
      });
      titleY = 1220;
      t = ty + 300;
      break;
    }
    case 'tiles': {
      const objs: IconName[] = spec.objects?.length ? spec.objects : ['wallet', 'shopping-bag', 'car', 'utensils', 'ticket', 'plane', 'receipt', 'gift'];
      const tileFill = dark ? 'rgba(255, 255, 255, 0.07)' : mix(palette.background, palette.primary, 0.1);
      const ink = dark ? palette.accent : palette.primary;
      let k = 0;
      for (const dy of [-1, 0, 1]) {
        for (const dx of [-1, 0, 1]) {
          const x = CX + dx * 220, y = 720 + dy * 220;
          const st = t + (Math.abs(dx) + Math.abs(dy)) * 110;
          if (dx === 0 && dy === 0) {
            if (spec.icon) appIcon(x, y, 250, st, 'pop', 'squircle');
            else {
              shape('tile-main', 'Main Tile', x, y, 200, 200, st, 'pop', { variant: 'rect', fill: palette.primary, borderRadius: 52 });
              text('monogram', 'Monogram', y, st + 150, 'pop', { content: letters, fontSize: 96, fontWeight: 800, color: readable('#FFFFFF', palette.primary, 2.5) });
            }
            continue;
          }
          shape('tile', 'Service Tile', x, y, 180, 180, st, 'pop', { variant: 'rect', fill: tileFill, borderRadius: 48 }, undefined, 550);
          iconImg(objs[k % objs.length], x, y, 80, st + 90, 'pop', ink);
          k++;
        }
      }
      titleY = 1170;
      t += 2 * 110 + 300;
      break;
    }
    case 'route': {
      shape('map', 'Map Card', CX, 730, 880, 780, t, 'blurIn', { variant: 'rect', fill: panel, borderRadius: 56 }, undefined, 700);
      const street = dark ? 'rgba(255, 255, 255, 0.07)' : alpha(textColor, 0.07);
      [250, 430, 640, 830].forEach(x => shape('street', 'Street', x, 730, 14, 700, t + 150, 'wipe', { variant: 'rect', fill: street, borderRadius: 7 }));
      [470, 690, 930].forEach(y => shape('street', 'Street', CX, y, 800, 14, t + 200, 'wipe', { variant: 'rect', fill: street, borderRadius: 7 }));
      // Dotted route along a quadratic curve A -> B.
      const A = { x: 270, y: 960 }, C = { x: 300, y: 500 }, B = { x: 800, y: 520 };
      const at = (u: number) => ({
        x: (1 - u) ** 2 * A.x + 2 * (1 - u) * u * C.x + u * u * B.x,
        y: (1 - u) ** 2 * A.y + 2 * (1 - u) * u * C.y + u * u * B.y,
      });
      shape('start', 'Start Marker', A.x, A.y, 56, 56, t + 300, 'pop', { variant: 'circle', fill: palette.accent });
      shape('start-in', 'Start Marker Core', A.x, A.y, 22, 22, t + 360, 'pop', { variant: 'circle', fill: '#FFFFFF' });
      for (let i = 1; i <= 11; i++) {
        const q = at(i / 12);
        shape('route-dot', 'Route Dot', q.x, q.y, 16, 16, t + 350 + i * 45, 'pop', { variant: 'circle', fill: palette.primary }, undefined, 350);
      }
      const v = at(0.42);
      iconImg(spec.objects?.[0] ?? 'bike', v.x + 70, v.y - 10, 96, t + 600, 'pop', primary);
      idleLast({ idle: 'float', idleAmount: 7, idlePeriod: 1400 });
      const pinStart = t + 350 + 12 * 45;
      shape('pin-shadow', 'Pin Shadow', B.x, B.y + 8, 64, 18, pinStart + 200, 'expand', { variant: 'rect', fill: 'rgba(0, 0, 0, 0.18)', borderRadius: 9 });
      iconImg('map-pin', B.x, B.y - 58, 132, pinStart, 'drop', palette.primary);
      titleY = 1230;
      t = pinStart - 300; // title rises while the pin lands
      break;
    }
    case 'chart': {
      shape('chart-card', 'Chart Card', CX, 740, 860, 700, t, 'blurIn', { variant: 'rect', fill: panel, borderRadius: 56 }, undefined, 700);
      shape('baseline', 'Baseline', CX, 1012, 700, 4, t + 150, 'wipe', { variant: 'rect', fill: dark ? 'rgba(255,255,255,0.18)' : alpha(textColor, 0.15), borderRadius: 2 });
      const heights = [150, 210, 180, 280, 340, 430];
      const soft = mix(palette.background, palette.primary, dark ? 0.45 : 0.3);
      heights.forEach((h, i) => shape('chart-bar', `Bar ${i + 1}`, 265 + i * 110, 1008 - h / 2, 64, h, t + 200 + i * 90, 'rise',
        { variant: 'rect', fill: i === heights.length - 1 ? palette.primary : soft, borderRadius: 18 }, undefined, 700));
      const chipAt = t + 200 + heights.length * 90 + 150;
      shape('chip', 'Gain Chip', 770, 470, 250, 84, chipAt, 'pop', { variant: 'rect', fill: palette.primary, borderRadius: 42 });
      text('chip-text', 'Gain', 470, chipAt + 120, 'pop', { content: '+24.8%', fontSize: 40, fontWeight: 700, color: readable('#FFFFFF', palette.primary, 2.5), fontFamily: 'Inter, sans-serif' });
      layers[layers.length - 1].position.x = 770;
      if (spec.icon) iconImg(spec.icon, 330, 470, 92, chipAt, 'pop', dark ? palette.accent : palette.primary);
      titleY = 1200;
      t += 500; // title follows the first bars, not the whole chart
      break;
    }
    case 'scan': {
      const cy = 760, half = 240;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy], i) => {
        const cx0 = CX + sx * half, cy0 = cy + sy * half;
        shape('bracket', 'Scan Bracket', cx0 - sx * 48, cy0, 110, 14, t + i * 60, 'pop', { variant: 'rect', fill: palette.primary, borderRadius: 7 });
        shape('bracket', 'Scan Bracket', cx0, cy0 - sy * 48, 14, 110, t + i * 60, 'pop', { variant: 'rect', fill: palette.primary, borderRadius: 7 });
      });
      const ink = dark ? '#FFFFFF' : textColor;
      [[-120, -120], [120, -120], [-120, 120]].forEach(([dx, dy]) => {
        shape('finder', 'QR Finder', CX + dx, cy + dy, 100, 100, t + 300, 'blurIn', { variant: 'rect', fill: 'transparent', stroke: ink, strokeWidth: 14, borderRadius: 16 });
        shape('finder-core', 'QR Finder Core', CX + dx, cy + dy, 40, 40, t + 340, 'blurIn', { variant: 'rect', fill: ink, borderRadius: 7 });
      });
      const MODULES = [[-20, -150], [20, -110], [-20, -70], [-150, -20], [-110, 20], [-70, -20], [70, 20], [110, -20], [150, 20],
        [20, 70], [-20, 110], [20, 150], [70, 110], [110, 150], [150, 110], [110, 70]];
      MODULES.forEach(([dx, dy], i) => shape('module', 'QR Module', CX + dx, cy + dy, 28, 28, t + 380 + (i % 4) * 40, 'blurIn',
        { variant: 'rect', fill: ink, borderRadius: 5 }));
      if (spec.icon) appIcon(CX, cy, 130, t + 500, 'pop', 'squircle');
      shape('scan-glow', 'Scan Glow', CX, cy, 430, 44, t + 700, 'fade', { variant: 'rect', fill: alpha(palette.accent, 0.22), borderRadius: 22 });
      idleLast({ idle: 'float', idleAmount: 200, idlePeriod: 2200 });
      shape('scan-line', 'Scan Line', CX, cy, 430, 8, t + 700, 'fade', { variant: 'rect', fill: palette.accent, borderRadius: 4 });
      idleLast({ idle: 'float', idleAmount: 200, idlePeriod: 2200 });
      titleY = 1150;
      t += 700;
      break;
    }
    case 'fan': {
      const objs: IconName[] = spec.objects?.length ? spec.objects : ['sun', 'heart', 'star'];
      const fills = [palette.primary, palette.accent, mix(palette.primary, palette.accent, 0.5)];
      const card = dark ? '#1C1C22' : '#FFFFFF';
      const ink = dark ? 'rgba(255, 255, 255, 0.28)' : alpha(textColor, 0.18);
      const rot = (cx: number, cy: number, dx: number, dy: number, deg: number) => {
        const a = (deg * Math.PI) / 180;
        return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
      };
      ([[-1, 395, 800, -12], [1, 685, 800, 12], [0, 540, 760, 0]] as const).forEach(([k, cx, cy, deg], i) => {
        const st = t + i * 180;
        const sway = { idle: 'sway' as const, idleAmount: 1.6, idlePeriod: 3600, idlePhase: i * 500 };
        const put = (dx: number, dy: number) => rot(cx, cy, dx, dy, deg);
        shape('photo-card', 'Photo Card', cx, cy, 340, 440, st, 'rise', { variant: 'rect', fill: card, borderRadius: 36, stroke: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)', strokeWidth: 2 }, undefined, 750);
        tiltLast(deg); idleLast(sway);
        const ph = put(0, -50);
        shape('photo', 'Photo', ph.x, ph.y, 296, 296, st + 80, 'rise', { variant: 'rect', fill: fills[k + 1], borderRadius: 24 }, undefined, 750);
        tiltLast(deg); idleLast(sway);
        iconImg(objs[(k + 1) % objs.length], ph.x, ph.y, 120, st + 300, 'pop', readable('#FFFFFF', fills[k + 1], 2));
        tiltLast(deg); idleLast(sway);
        const l1 = put(-40, 140), l2 = put(-70, 172);
        shape('caption', 'Caption', l1.x, l1.y, 210, 14, st + 350, 'wipe', { variant: 'rect', fill: ink, borderRadius: 7 });
        tiltLast(deg); idleLast(sway);
        shape('caption', 'Caption', l2.x, l2.y, 150, 14, st + 400, 'wipe', { variant: 'rect', fill: ink, borderRadius: 7 });
        tiltLast(deg); idleLast(sway);
      });
      titleY = 1170;
      t += 3 * 180 + 200;
      break;
    }
    case 'float3d': {
      const kinds: Object3D[] = spec.objects3d?.length ? spec.objects3d : ['sphere', 'cube', 'torus', 'capsule', 'sphere', 'pyramid'];
      const SPOTS: Array<[number, number, number, number]> = [
        [230, 420, 210, -0.5], [860, 390, 150, 0.7], [900, 1430, 190, 0.6], [170, 1380, 130, -0.3], [770, 1600, 96, 0.9], [640, 250, 84, -0.8],
      ];
      SPOTS.forEach(([x, y, size, depth], i) => {
        const kind = kinds[i % kinds.length];
        const h = kind === 'torus' ? size * (140 / 220) : kind === 'capsule' ? size * 2 : kind === 'planet' ? size * 0.75 : size;
        const w = kind === 'capsule' ? size : size;
        image('obj3d', `3D ${kind}`, x, y, w, h, t + i * 120, 'zoomDepth', object3dArt(kind, tone(i), palette.accent, spec.icon), undefined, 1000);
        idleLast({ idle: i % 2 ? 'float' : 'tilt', idleAmount: i % 2 ? 14 : 12, idlePeriod: 3000 + i * 400, idlePhase: i * 300 });
        layers[layers.length - 1].depth = depth;
        if (kind === 'capsule') tiltLast(-28);
      });
      shadow(CX, 990, 300, t + 300);
      icon3d(CX, 760, 330, t + 200, 'tumble', 1100);
      idleLast({ idle: 'tilt', idleAmount: 8, idlePeriod: 4200 });
      titleY = 1100;
      t += 900;
      break;
    }
    case 'coin': {
      const gold = palette.primary;
      shape('coin-glow', 'Halo', CX, 760, 560, 560, t, 'expand', { variant: 'circle', fill: palette.accent }, dark ? 0.18 : 0.14, 1000);
      idleLast({ idle: 'breathe', idleAmount: 0.06, idlePeriod: 2600 });
      shadow(CX, 1015, 320, t + 200);
      image('coin', 'Coin', CX, 760, 420, 420, t + 100, 'flipY', coinArt(gold, spec.icon), undefined, 900);
      idleLast({ idle: 'spin3d', idlePeriod: 3600 });
      ([[220, 500, 130, 2600, -0.4], [870, 580, 110, 3000, 0.7], [820, 1000, 90, 2200, 0.5], [250, 1010, 80, 2800, -0.6]] as const)
        .forEach(([x, y, size, per, depth], i) => {
          image('mini-coin', 'Small Coin', x, y, size, size, t + 300 + i * 120, 'pop', coinArt(gold, spec.icon), undefined, 600);
          idleLast({ idle: 'spin3d', idlePeriod: per, idlePhase: i * 500 });
          layers[layers.length - 1].depth = depth;
        });
      ([[150, 330], [930, 300], [960, 860], [120, 760]] as const).forEach(([x, y], i) => {
        iconImg('sparkle', x, y, 70, t + 500 + i * 150, 'pop', palette.accent);
        idleLast({ idle: 'shimmer', idleAmount: 0.8, idlePeriod: 1400, idlePhase: i * 350 });
      });
      titleY = 1170;
      t += 800;
      break;
    }
    case 'planet': {
      [[160, 300], [900, 240], [980, 700], [90, 860], [820, 1060], [300, 1120]].forEach(([x, y], i) => {
        iconImg('sparkle', x, y, 34 + (i % 3) * 14, t + i * 90, 'pop', alpha(palette.accent, 0.9));
        idleLast({ idle: 'shimmer', idleAmount: 0.85, idlePeriod: 1600 + i * 200, idlePhase: i * 260 });
        layers[layers.length - 1].depth = -0.7;
      });
      image('planet', 'Planet', CX, 770, 920, 690, t, 'zoomDepth', planetArt(palette.primary, palette.accent), undefined, 1200);
      idleLast({ idle: 'float', idleAmount: 8, idlePeriod: 4200 });
      layers[layers.length - 1].depth = -0.25;
      ([[82, 5200, 0], [56, 7400, 2400]] as const).forEach(([size, per, phase], i) => {
        image('moon', 'Moon', CX, 770, size, size, t + 600 + i * 200, 'pop', sphereArt(i ? palette.accent : mix(palette.primary, '#FFFFFF', 0.5)), undefined, 600);
        idleLast({ idle: 'orbit', idleAmount: 440 - i * 40, idleSquash: 0.28, idlePeriod: per, idlePhase: phase });
        layers[layers.length - 1].depth = 0.5;
      });
      titleY = 1240;
      t += 900;
      break;
    }
    case 'cubes': {
      const CELLS: Array<[number, number]> = [[540, 620], [460, 712], [620, 712], [380, 804], [540, 804], [700, 804]];
      shadow(CX, 990, 520, t);
      CELLS.forEach(([x, y], i) => {
        image('cube', 'Cube', x, y, 176, 185, t + i * 130, 'drop', object3dArt('cube', tone(i), palette.accent), undefined, 800);
        layers[layers.length - 1].depth = 0.2 + (y - 620) / 600;
      });
      if (spec.icon) {
        iconImg(spec.icon, 540, 595, 70, t + CELLS.length * 130 + 200, 'pop', readable('#FFFFFF', mix(palette.primary, '#FFFFFF', 0.35), 2));
      }
      titleY = 1130;
      t += CELLS.length * 130 + 200;
      break;
    }
    case 'glass': {
      const cards: Array<[number, number, number, number, number, number]> = [
        [610, 640, 600, 380, 8, -0.4], [470, 760, 640, 400, -6, 0], [540, 880, 680, 420, 0, 0.5],
      ];
      cards.forEach(([x, y, w, h, deg, depth], i) => {
        image('glass', `Glass Card ${i + 1}`, x, y, w, h, t + i * 180, 'swing', glassArt(w, h, palette.primary, dark), undefined, 900);
        tiltLast(deg);
        layers[layers.length - 1].depth = depth;
        if (i === 2) idleLast({ idle: 'tilt', idleAmount: 5, idlePeriod: 5000 });
      });
      const fx = 540 - 340 + 110, fy = 880 - 210 + 100, st = t + 2 * 180 + 300;
      appIcon(fx, fy, 130, st, 'pop', 'squircle');
      const ink = dark ? 'rgba(255, 255, 255, 0.4)' : alpha(textColor, 0.25);
      shape('glass-line', 'Text Line', 610, fy - 18, 300, 18, st + 100, 'wipe', { variant: 'rect', fill: ink, borderRadius: 9 });
      shape('glass-line', 'Text Line', 570, fy + 22, 220, 14, st + 160, 'wipe', { variant: 'rect', fill: ink, borderRadius: 7 });
      shape('glass-chip', 'Chip', 680, 880 + 110, 260, 70, st + 260, 'pop', { variant: 'rect', fill: palette.primary, borderRadius: 35 });
      shape('glass-bar', 'Text Line', 380, 880 + 110, 220, 14, st + 200, 'wipe', { variant: 'rect', fill: ink, borderRadius: 7 });
      titleY = 1220;
      t = st + 200;
      break;
    }
    case 'icon3d': {
      [0, 1].forEach(i => {
        shape('aura', 'Aura Ring', CX, 800, 560, 560, t + i * 900, 'expand', { variant: 'circle', fill: 'transparent', stroke: palette.accent, strokeWidth: 4 }, 0.5);
        idleLast({ idle: 'ripple', idleAmount: 0.9, idlePeriod: 2600, idlePhase: i * 1300 });
      });
      shadow(CX, 1120, 460, t + 200);
      icon3d(CX, 790, 520, t, 'tumble', 1200);
      idleLast({ idle: 'tilt', idleAmount: 9, idlePeriod: 4200 });
      titleY = 1260;
      t += 800;
      break;
    }
    case 'tunnel': {
      for (let i = 0; i < 8; i++) {
        const size = 1500 - i * 170;
        shape('tunnel', 'Tunnel Frame', CX, 800, size, size, t + i * 90, 'zoomDepth',
          { variant: 'rect', fill: 'transparent', stroke: i % 2 ? palette.accent : primary, strokeWidth: 6, borderRadius: size * 0.18 },
          0.15 + i * 0.09, 900);
        tiltLast(i * 7);
        idleLast({ idle: 'breathe', idleAmount: 0.03, idlePeriod: 2000, idlePhase: -i * 160 });
        layers[layers.length - 1].depth = -0.8 + i * 0.18;
      }
      if (spec.icon) appIcon(CX, 800, 230, t + 800, 'zoomDepth', 'squircle');
      else icon3d(CX, 800, 230, t + 800, 'zoomDepth');
      titleY = 1300;
      t += 1000;
      break;
    }
    case 'orbit3d': {
      image('orbit-path', 'Orbit Path', CX, 790, 800, 248, t, 'blurIn', orbitPathArt(alpha(textColor, 0.35), 380, 114), undefined, 900);
      layers[layers.length - 1].depth = -0.2;
      image('core', 'Core Sphere', CX, 790, 280, 280, t + 150, 'pop', sphereArt(palette.primary), undefined, 800);
      idleLast({ idle: 'breathe', idleAmount: 0.03, idlePeriod: 3000 });
      layers[layers.length - 1].depth = 0.2;
      if (spec.icon) iconImg(spec.icon, CX, 790, 110, t + 500, 'pop', readable('#FFFFFF', palette.primary, 2));
      ([[86, 0], [60, 2000], [100, 4000]] as const).forEach(([size, phase], i) => {
        image('satellite', 'Satellite', CX, 790, size, size, t + 400 + i * 150, 'pop', sphereArt(i === 1 ? mix(palette.accent, '#FFFFFF', 0.3) : palette.accent), undefined, 600);
        idleLast({ idle: 'orbit', idleAmount: 380, idleSquash: 0.3, idlePeriod: 6000, idlePhase: phase });
        layers[layers.length - 1].depth = 0.6;
      });
      titleY = 1180;
      t += 900;
      break;
    }
    case 'wordbox': {
      // Ticket-box wordmark: last word stamped into an inverted box with ticket notches.
      const words = spec.appName.trim().split(/\s+/);
      const head = words.length > 1 ? words.slice(0, -1).join(' ') : spec.appName;
      const boxed = words.length > 1 ? words[words.length - 1] : (spec.tagline || 'now').toUpperCase();
      const S = Math.round(Math.min(150, 880 / (Math.max(head.length, boxed.length) * (font.em - 0.02))));
      const bS = words.length > 1 ? S : Math.round(S * 0.42);
      const boxW = Math.min(980, boxed.length * bS * font.em + bS * 0.9), boxH = Math.round(bS * 1.32);
      const y1 = 860, y2 = y1 + S * 0.62 + boxH * 0.6;
      const ink = displayColor, boxFill = displayColor, boxInk = readable(palette.background, displayColor, 3);
      shape('stub', 'Ticket Stub', 170, 430, 150, 84, t + 600, 'drop', { variant: 'rect', fill: palette.accent, borderRadius: 14 }, 0.9, 800);
      tiltLast(-18); idleLast({ idle: 'float', idleAmount: 10, idlePeriod: 3000 });
      shape('stub', 'Ticket Stub', 900, 1420, 130, 74, t + 700, 'drop', { variant: 'rect', fill: palette.primary, borderRadius: 12 }, 0.9, 800);
      tiltLast(14); idleLast({ idle: 'float', idleAmount: 12, idlePeriod: 3400 });
      image('accent3d', 'Accent Sphere', 880, 470, 120, 120, t + 800, 'pop', sphereArt(palette.accent), undefined, 600);
      idleLast({ idle: 'float', idleAmount: 14, idlePeriod: 3600 });
      text('word', 'Brand Name', y1, t, 'rise', { content: head, fontSize: S, fontWeight: 900, color: ink, letterSpacing: -0.01 }, undefined, 700);
      const st = t + 420;
      shape('box', 'Ticket Box', CX, y2, boxW, boxH, st, 'stamp', { variant: 'rect', fill: boxFill, borderRadius: Math.round(boxH * 0.22) }, undefined, 650);
      tiltLast(-4);
      [-1, 1].forEach(side => {
        const dx = side * boxW / 2, a = (-4 * Math.PI) / 180;
        shape('notch', 'Ticket Notch', CX + dx * Math.cos(a), y2 + dx * Math.sin(a), boxH * 0.34, boxH * 0.34, st, 'stamp',
          { variant: 'circle', fill: palette.background }, undefined, 650);
      });
      text('boxed', 'Brand Highlight', y2, st, 'stamp', { content: boxed, fontSize: bS, fontWeight: 900, color: boxInk, letterSpacing: words.length > 1 ? -0.01 : 0.18 }, undefined, 650);
      tiltLast(-4);
      skipTitle = true;
      if (words.length === 1) skipTagline = true;
      titleY = y1; titleSize = S;
      taglineY = y2 + boxH * 0.5 + 90;
      t = st + 500;
      break;
    }
    case 'blobs': {
      const letters2 = (spec.monogram || spec.appName.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || 'A');
      image('blob', 'Blob A', 450, 790, 760, 760, t, 'zoomDepth', blobArt(palette.primary, mix(palette.primary, palette.accent, 0.35), 3), undefined, 1100);
      idleLast({ idle: 'sway', idleAmount: 6, idlePeriod: 5200 });
      image('blob', 'Blob B', 650, 930, 620, 620, t + 180, 'zoomDepth', blobArt(palette.accent, mix(palette.accent, palette.primary, 0.3), 9), 0.92, 1100);
      idleLast({ idle: 'breathe', idleAmount: 0.05, idlePeriod: 4200 });
      image('accent3d', 'Accent Sphere', 860, 520, 110, 110, t + 700, 'pop', sphereArt(mix(palette.accent, '#FFFFFF', 0.25)), undefined, 600);
      idleLast({ idle: 'float', idleAmount: 16, idlePeriod: 3400 });
      text('mark', 'Mark', 850, t + 500, 'stamp', {
        content: letters2, fontSize: 280, fontWeight: 900, color: readable('#FFFFFF', palette.primary, 2.2), letterSpacing: -0.04,
      }, undefined, 700);
      titleY = 1330;
      t += 900;
      break;
    }
    case 'arch': {
      const base = 1180;
      ([[620, 860, palette.primary], [480, 700, palette.accent], [340, 540, mix(palette.primary, '#FFFFFF', 0.4)]] as const)
        .forEach(([w, h, c], i) => {
          image('arch', `Arch ${i + 1}`, CX, base - h / 2, w, h, t + i * 150, 'enterUp', archArt(c, '#FFFFFF'), undefined, 1000);
          layers[layers.length - 1].depth = -0.3 + i * 0.25;
        });
      image('sun', 'Sun Sphere', CX, base - 540 + 190, 170, 170, t + 650, 'pop', sphereArt(mix(palette.accent, '#FFD60A', 0.4)), undefined, 700);
      idleLast({ idle: 'float', idleAmount: 10, idlePeriod: 3400 });
      shape('floor', 'Floor Line', CX, base + 3, 780, 6, t + 400, 'wipe', { variant: 'rect', fill: textColor, borderRadius: 3 }, 0.85, 800);
      titleY = 1320;
      t += 900;
      break;
    }
    case 'blocks': {
      const bands: Array<[number, string, AnimationType]> = [
        [500, palette.primary, 'enterLeft'], [960, palette.accent, 'enterRight'], [1420, mix(palette.primary, palette.accent, 0.5), 'enterLeft'],
      ];
      bands.forEach(([y, c, enter], i) => {
        shape('band', `Colour Band ${i + 1}`, CX, y, 1900, 400, t + i * 130, enter, { variant: 'rect', fill: c }, undefined, 900);
        tiltLast(-12);
      });
      image('accent3d', 'Accent Torus', 830, 470, 220, 140, t + 700, 'pop', object3dArt('torus', mix(palette.accent, '#FFFFFF', 0.2), palette.accent), undefined, 700);
      idleLast({ idle: 'tilt', idleAmount: 12, idlePeriod: 3600 });
      titleY = 950;
      titleColor = readable('#FFFFFF', palette.accent, 3);
      taglineColor = alpha(titleColor, 0.85);
      titleEnter = 'stamp';
      t += 3 * 130 + 450;
      break;
    }
    case 'ribbon': {
      if (spec.icon) appIcon(CX, 560, 230, t, 'pop', 'squircle');
      image('accent3d', 'Accent Torus', 850, 420, 200, 128, t + 500, 'pop', object3dArt('torus', palette.accent, palette.primary), undefined, 700);
      idleLast({ idle: 'tilt', idleAmount: 12, idlePeriod: 3800 });
      image('accent3d', 'Accent Sphere', 220, 1420, 120, 120, t + 650, 'pop', sphereArt(palette.primary), undefined, 700);
      idleLast({ idle: 'float', idleAmount: 14, idlePeriod: 3200 });
      titleY = 860;
      const rt = t + 500;
      shape('ribbon', 'Ribbon', CX, 1080, 1400, 150, rt, 'enterRight', { variant: 'rect', fill: palette.primary, borderRadius: 0 }, undefined, 900);
      tiltLast(-6);
      shape('ribbon-thin', 'Ribbon Accent', CX, 1185, 1400, 34, rt + 120, 'enterLeft', { variant: 'rect', fill: palette.accent }, undefined, 900);
      tiltLast(-6);
      if (spec.tagline) {
        text('ribbon-text', 'Tagline', 1080, rt + 150, 'enterRight', {
          content: spec.tagline.toUpperCase(), fontFamily: 'Inter, sans-serif', fontSize: 44, fontWeight: 800,
          color: readable('#FFFFFF', palette.primary, 2.5), letterSpacing: 0.08,
        }, undefined, 900);
        tiltLast(-6);
      }
      skipTagline = true;
      t += 300;
      break;
    }
    case 'monoline': {
      // Ribbon monogram: each stroke draws on as an overlapping gradient ribbon.
      const ch = (spec.monogram || spec.appName.replace(/[^A-Za-z]/g, '').slice(0, 1) || 'M').toUpperCase()[0];
      const strokes = LETTER_STROKES[ch] ?? LETTER_STROKES.M;
      const size = 440, thick = Math.round(size * 0.17), ox = CX - size / 2, oy = 800 - size / 2;
      const ramp = [palette.primary, mix(palette.primary, palette.accent, 0.5), palette.accent, mix(palette.accent, '#FFD60A', 0.45)];
      let at = t;
      strokes.forEach((pts, si) => {
        const from = ramp[si % ramp.length], to = ramp[(si + 1) % ramp.length];
        for (let k = 0; k < pts.length - 1; k++) {
          const [x1, y1] = [ox + pts[k][0] * size, oy + pts[k][1] * size];
          const [x2, y2] = [ox + pts[k + 1][0] * size, oy + pts[k + 1][1] * size];
          const len = Math.hypot(x2 - x1, y2 - y1);
          const ms = Math.max(90, Math.round(len * 0.9));
          const f = mix(from, to, k / Math.max(1, pts.length - 1)), g = mix(from, to, (k + 1) / Math.max(1, pts.length - 1));
          image('ribbon', `Ribbon ${si + 1}.${k + 1}`, (x1 + x2) / 2, (y1 + y2) / 2, len + thick, thick, at, 'wipe', ribbonArt(len + thick, thick, f, g), 0.94, ms);
          tiltLast((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI);
          layers[layers.length - 1].depth = 0.35;
          at += Math.round(ms * 0.8);
        }
        at += 60;
      });
      titleY = 1160;
      titleColor = displayColor;
      t = Math.min(at, t + 1400);
      break;
    }
    case 'spectrum': {
      const n = 26;
      for (let i = 0; i < n; i++) {
        const d = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
        const c = mix(palette.primary, palette.accent, i / (n - 1));
        shape('line', 'Light Line', 40 + (i * 1000) / (n - 1), H / 2, 14 + Math.round((1 - d) * 14), H, t + Math.round(d * 420), 'grow',
          { variant: 'rect', fill: c, borderRadius: 14 }, 0.35 + (1 - d) * 0.45, 900);
        idleLast({ idle: 'shimmer', idleAmount: 0.5, idlePeriod: 900 + (i % 5) * 220, idlePhase: i * 90 });
        layers[layers.length - 1].depth = -0.6 + (1 - d) * 0.4;
      }
      titleY = 940;
      titleEnter = 'zoomDepth';
      titleColor = readable('#FFFFFF', palette.background, 3);
      titleSize = Math.min(titleSize + 30, fit(150));
      t += 650;
      break;
    }
    case 'mascot': {
      shadow(CX, 1060, 300, t + 300);
      image('mascot', 'Mascot', CX, 800, 400, 420, t, 'drop', mascotArt(palette.primary, palette.accent), undefined, 1000);
      idleLast({ idle: 'bounce', idleAmount: 0.06, idlePeriod: 1500 });
      layers[layers.length - 1].depth = 0.5;
      const bt = t + 900;
      shape('bubble', 'Speech Bubble', 800, 540, 230, 120, bt, 'pop', { variant: 'rect', fill: '#FFFFFF', borderRadius: 60, stroke: 'rgba(0,0,0,0.08)', strokeWidth: 3 }, undefined, 500);
      shape('bubble-tail', 'Speech Bubble Tail', 730, 600, 36, 36, bt, 'pop', { variant: 'rect', fill: '#FFFFFF', borderRadius: 6 }, undefined, 500);
      tiltLast(45);
      text('bubble-text', 'Speech Text', 540, bt + 150, 'pop', { content: spec.monogram ? spec.monogram : 'hi!', fontSize: 56, fontWeight: 900, color: '#1A1A1A' }, undefined, 500);
      layers[layers.length - 1].position.x = 800;
      ([[200, 460], [900, 860], [170, 960]] as const).forEach(([x, y], i) => {
        iconImg('sparkle', x, y, 60, bt + i * 120, 'pop', palette.accent);
        idleLast({ idle: 'shimmer', idleAmount: 0.7, idlePeriod: 1400, idlePhase: i * 300 });
      });
      titleY = 1180;
      t += 1000;
      break;
    }
    case 'pinwheel': {
      // Four evenly spaced hues from the brand colour (red / yellow / green / blue style).
      const colors = [palette.primary, hueShift(palette.primary, 90), hueShift(palette.primary, 180), hueShift(palette.primary, 270)];
      const enters: AnimationType[] = ['enterDown', 'enterRight', 'enterUp', 'enterLeft'];
      const cy = 800;
      for (let i = 0; i < 4; i++) {
        const a = (i * 90 * Math.PI) / 180;
        const dx = 52, dy = -118;
        const x = CX + dx * Math.cos(a) - dy * Math.sin(a), y = cy + dx * Math.sin(a) + dy * Math.cos(a);
        shape('capsule', `Capsule ${i + 1}`, x, y, 92, 250, t + i * 110, enters[i], { variant: 'rect', fill: colors[i], borderRadius: 46 }, undefined, 900);
        tiltLast(i * 90);
        shape('capsule-dot', `Capsule Dot ${i + 1}`, CX + (dx + 150) * Math.cos(a) - (dy + 64) * Math.sin(a), cy + (dx + 150) * Math.sin(a) + (dy + 64) * Math.cos(a),
          92, 92, t + 500 + i * 110, 'pop', { variant: 'circle', fill: colors[i] }, undefined, 500);
      }
      titleY = 1170;
      t += 900;
      break;
    }
    case 'swoosh': {
      titleY = 880;
      titleSize = fit(150);
      titleEnter = 'rise';
      if (spec.icon) appIcon(CX, 560, 200, t, 'pop', 'squircle');
      const st = t + 520;
      image('swoosh', 'Smile Swoosh', CX + 20, 880 + titleSize * 0.62, Math.min(700, titleSize * name.length * 0.55), 160, st, 'wipe',
        swooshArt(palette.accent), undefined, 750);
      taglineY = 880 + titleSize * 0.62 + 140;
      break;
    }
    case 'emboss': {
      const letter = (spec.monogram || spec.appName.replace(/[^A-Za-z]/g, '').slice(0, 1) || 'C').toUpperCase()[0];
      shape('halo', 'Halo', CX, 780, 560, 560, t, 'expand', { variant: 'circle', fill: palette.accent }, 0.08, 1200);
      image('badge', 'Metal Badge', CX, 780, 380, 418, t + 100, 'tumble', metalBadgeArt(letter, palette.accent), undefined, 1100);
      idleLast({ idle: 'tilt', idleAmount: 6, idlePeriod: 4600 });
      // Light glint sweeping across the screen once the badge has landed.
      layers.push({
        id: uid('glint'), name: 'Light Sweep', type: 'shape', position: { x: CX, y: 780 }, size: { width: 90, height: 1400 }, rotation: 24, opacity: 0.14,
        timeline: { start: t + 1150, duration: 700, easing: 'ease-in-out' },
        animation: { enter: 'enterLeft', enterDuration: 350, exit: 'clearRight', exitDuration: 350 },
        props: { variant: 'rect', fill: '#FFFFFF', borderRadius: 70 },
      } as ShapeLayer);
      titleY = 1130;
      titleColor = readable('#F4F1EA', palette.background, 3);
      t += 1000;
      break;
    }
    case 'rgbsplit': {
      const cyan = palette.accent, red = palette.primary;
      const markY = 780;
      const ink = readable('#FFFFFF', palette.background, 3);
      const markers: Array<[string, number, number, number]> = [[cyan, -10, -8, 0], [red, 10, 8, 300], [ink, 0, 0, 0]];
      markers.forEach(([c, dx, dy, ph], i) => {
        if (spec.icon) image('mark', i === 2 ? 'Mark' : 'Mark Echo', CX + dx, markY + dy, 300, 300, t, 'glitch', glyphArt(spec.icon, c, 2.2), i === 2 ? 1 : 0.9, 700);
        else text('mark', i === 2 ? 'Mark' : 'Mark Echo', markY + dy, t, 'glitch', { content: letters, fontSize: 280, fontWeight: 900, color: c }, i === 2 ? 1 : 0.9, 700);
        if (i < 2) { layers[layers.length - 1].position.x = CX + dx; idleLast({ idle: 'float', idleAmount: 5, idlePeriod: 260 + i * 70, idlePhase: ph }); }
      });
      const ty = 1130;
      text('name-echo', 'Name Echo', ty - 4, t + 400, 'glitch', { content: name, fontSize: titleSize, color: cyan, letterSpacing: font.spacing }, 0.85, 600);
      layers[layers.length - 1].position.x = CX - 5;
      text('name-echo', 'Name Echo', ty + 4, t + 400, 'glitch', { content: name, fontSize: titleSize, color: red, letterSpacing: font.spacing }, 0.85, 600);
      layers[layers.length - 1].position.x = CX + 5;
      titleY = ty;
      titleColor = ink;
      titleEnter = 'glitch';
      t += 400;
      break;
    }
    case 'recdisc': {
      // Voice-studio intro: spinning REC disc, live waveform, typed status line.
      const rec = '#FF3B30';
      text('rec', 'REC Light', 330, t, 'fade', { content: '● REC', fontFamily: '"JetBrains Mono", monospace', fontSize: 30, fontWeight: 700, color: rec, letterSpacing: 0.2 }, undefined, 300);
      idleLast({ idle: 'shimmer', idleAmount: 0.85, idlePeriod: 1000 });
      shadow(CX, 1035, 420, t + 200, 0.7);
      image('disc', 'Record Disc', CX, 740, 540, 540, t, 'zoomDepth', discArt(palette.primary, rec), undefined, 1000);
      idleLast({ idle: 'spin', idlePeriod: 2600 });
      image('wave', 'Voice Waveform', CX, 1140, 900, 198, t + 600, 'wipe', waveformArt(palette.accent, 11), undefined, 900);
      idleLast({ idle: 'bounce', idleAmount: 0.3, idlePeriod: 640 });
      titleY = 1320;
      taglineY = 1400;
      text('status', 'Status Line', 1470, t + 1500, 'typewriter', {
        content: '[ SYNTHESISING_ ]', fontFamily: '"JetBrains Mono", monospace', fontSize: 26, fontWeight: 600, color: accentText, letterSpacing: 0.12,
      }, 0.9, 900);
      t += 900;
      break;
    }
    case 'pixel': {
      const ch = (spec.monogram || spec.appName.replace(/[^A-Za-z]/g, '').slice(0, 1) || 'P').toUpperCase()[0];
      const rows = PIXEL_FONT[ch] ?? PIXEL_FONT.P;
      const px = 72, step = 78, ox = CX - 2 * step, oy = 760 - 3 * step;
      const cells: Array<[number, number]> = [];
      rows.forEach((row, r) => [...row].forEach((c, k) => { if (c === '#') cells.push([k, r]); }));
      const order = cells.map((_, i) => i).sort((a, b) => ((a * 7919) % 101) - ((b * 7919) % 101));
      order.forEach((ci, rank) => {
        const [k, r] = cells[ci];
        shape('pixel', 'Pixel', ox + k * step, oy + r * step, px, px, t + rank * 38, 'pop',
          { variant: 'rect', fill: mix(palette.primary, palette.accent, r / 6), borderRadius: 8 }, undefined, 380);
      });
      titleY = 1170;
      t += cells.length * 38 + 200;
      break;
    }
    case 'flipboard': {
      const chars = [...spec.appName.toUpperCase().slice(0, 10)];
      const w = Math.min(96, Math.floor(940 / chars.length) - 8), h = Math.round(w * 1.42), gap = 8;
      const total = chars.length * (w + gap) - gap, x0 = CX - total / 2 + w / 2, y = 860;
      text('board-label', 'Board Label', y - h / 2 - 70, t, 'fade', { content: 'DEPARTURES', fontFamily: '"JetBrains Mono", monospace', fontSize: 26, fontWeight: 700, color: accentText, letterSpacing: 0.3 }, undefined, 400);
      shape('board', 'Board Panel', CX, y, total + 70, h + 70, t, 'blurIn', { variant: 'rect', fill: '#0E0E10', borderRadius: 20 }, undefined, 600);
      chars.forEach((c, i) => {
        const x = x0 + i * (w + gap), st = t + 300 + i * 110;
        shape('tile', 'Flap Tile', x, y, w, h, st, 'flip', { variant: 'rect', fill: '#1E1E22', borderRadius: 8 }, undefined, 600);
        if (c.trim()) {
          text('flap', 'Flap Letter', y + 2, st, 'flip', { content: c, fontFamily: '"JetBrains Mono", monospace', fontSize: Math.round(w * 0.95), fontWeight: 700, color: '#F5F5F0' }, undefined, 600);
          layers[layers.length - 1].position.x = x;
        }
        shape('split', 'Flap Split', x, y, w, 3, st, 'fade', { variant: 'rect', fill: '#0E0E10' }, undefined, 600);
      });
      skipTitle = true;
      taglineY = y + h / 2 + 100;
      titleY = y; titleSize = w;
      t += 300 + chars.length * 110;
      break;
    }
    case 'neonsign': {
      image('bricks', 'Brick Wall', CX, H / 2, W, H, 0, 'fade', brickArt(mix(palette.text, palette.primary, 0.3)), 1, 900, 'cover');
      layers[layers.length - 1].depth = -0.5;
      const fw = 820, fh = 520;
      image('neon-frame', 'Neon Frame', CX, 860, fw + 80, fh + 80, t, 'glitch', neonRectArt(palette.accent, fw, fh), undefined, 700);
      idleLast({ idle: 'shimmer', idleAmount: 0.22, idlePeriod: 1900 });
      titleY = 860;
      titleEnter = 'glitch';
      titleColor = readable(mix(palette.primary, '#FFFFFF', 0.55), palette.background, 3);
      titleShadow = `0 0 8px ${palette.primary}, 0 0 24px ${palette.primary}, 0 0 60px ${alpha(palette.primary, 0.8)}`;
      titleSize = Math.min(titleSize + 20, fit(140, 720));
      taglineY = 860 + fh / 2 + 110;
      taglineColor = readable(mix(palette.accent, '#FFFFFF', 0.4), palette.background, 3);
      t += 500;
      break;
    }
    case 'heartbeat': {
      iconImg('heart', CX, 560, 170, t, 'pop', palette.primary);
      idleLast({ idle: 'breathe', idleAmount: 0.14, idlePeriod: 860 });
      image('ecg', 'ECG Line', CX, 860, 1000, 300, t + 300, 'wipe', ecgArt(palette.primary), undefined, 1300);
      text('bpm', 'BPM', 1010, t + 1300, 'rise', { content: '72 BPM', fontFamily: '"JetBrains Mono", monospace', fontSize: 30, fontWeight: 700, color: accentText }, undefined, 500);
      layers[layers.length - 1].position.x = 860;
      titleY = 1140;
      t += 1100;
      break;
    }
    case 'aperture': {
      shape('lens-ring', 'Lens Ring', CX, 800, 600, 600, t, 'expand', { variant: 'circle', fill: '#121216', stroke: palette.primary, strokeWidth: 14 }, undefined, 800);
      for (let i = 0; i < 6; i++) {
        image('blade', `Iris Blade ${i + 1}`, CX, 800, 520, 520, t + 200 + i * 70, 'spinIn', bladeArt(mix(palette.primary, '#2A2A30', 0.45 + (i % 2) * 0.1)), undefined, 900);
        tiltLast(i * 60);
      }
      image('lens', 'Lens Glass', CX, 800, 210, 210, t + 900, 'pop', sphereArt(mix(palette.accent, '#0B1020', 0.35)), undefined, 600);
      idleLast({ idle: 'breathe', idleAmount: 0.04, idlePeriod: 2400 });
      titleY = 1220;
      t += 1000;
      break;
    }
    case 'liquid': {
      if (spec.icon) appIcon(CX, 360, 190, t, 'pop', 'squircle');
      image('wave-back', 'Liquid Back', CX + 40, 1180, W + 120, 1400, t, 'enterUp', liquidArt(palette.accent, mix(palette.accent, palette.primary, 0.6)), 0.55, 1500);
      idleLast({ idle: 'float', idleAmount: 18, idlePeriod: 3100, idlePhase: 700 });
      image('wave', 'Liquid', CX, 1230, W + 80, 1400, t + 150, 'enterUp', liquidArt(palette.primary, mix(palette.primary, '#000000', 0.25)), undefined, 1500);
      idleLast({ idle: 'float', idleAmount: 14, idlePeriod: 2600 });
      ([[200, 1500, 34], [330, 1650, 22], [760, 1560, 40], [900, 1720, 26], [520, 1780, 18], [640, 1420, 24]] as const).forEach(([x, y, d], i) => {
        shape('bubble', 'Bubble', x, y, d, d, t + 900 + i * 90, 'pop', { variant: 'circle', fill: 'transparent', stroke: 'rgba(255,255,255,0.6)', strokeWidth: 3 }, undefined, 400);
        idleLast({ idle: 'float', idleAmount: 40, idlePeriod: 1800 + i * 220, idlePhase: i * 300 });
      });
      titleY = 1000;
      titleColor = readable('#FFFFFF', palette.primary, 3);
      taglineColor = alpha(titleColor, 0.85);
      loaderY = 1700;
      t += 1100;
      break;
    }
    case 'terminal': {
      const wy = 800, ww = 900, wh = 640;
      const top = wy - wh / 2;
      shape('window', 'Terminal Window', CX, wy, ww, wh, t, 'flip', { variant: 'rect', fill: '#0D1117', borderRadius: 26, stroke: 'rgba(255,255,255,0.08)', strokeWidth: 2 }, undefined, 800);
      ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, i) =>
        shape('light', 'Window Light', CX - ww / 2 + 50 + i * 40, top + 44, 22, 22, t + 300, 'pop', { variant: 'circle', fill: c }, undefined, 300));
      const slug = spec.appName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const lines: Array<[string, string]> = [
        [`$ npx create-${slug}`, '#E6EDF3'], ['✓ dependencies installed', '#3FB950'], ['✓ ready in 1.2s', '#3FB950'], [`> launching ${spec.appName}…`, palette.accent],
      ];
      const fs = 30, left = CX - ww / 2 + 56;
      lines.forEach(([txt, c], i) => {
        text('code', 'Code Line', top + 130 + i * 70, t + 500 + i * 420, 'typewriter', { content: txt, fontFamily: '"JetBrains Mono", monospace', fontSize: fs, fontWeight: 500, color: c, align: 'left' }, undefined, 380);
        layers[layers.length - 1].position.x = left + (txt.length * fs * 0.6) / 2;
      });
      const last = lines[lines.length - 1][0];
      shape('cursor', 'Cursor', left + last.length * fs * 0.6 + 16, top + 130 + 3 * 70, 16, 34, t + 500 + 4 * 420, 'fade', { variant: 'rect', fill: palette.accent }, undefined, 100);
      idleLast({ idle: 'shimmer', idleAmount: 1, idlePeriod: 900 });
      titleY = 1260;
      t += 500 + 4 * 420 - 600;
      break;
    }
    case 'warp': {
      [0, 1, 2].forEach(i => {
        image('warp', 'Warp Streaks', CX, H / 2, W, H, 0, 'fade', warpArt(i === 1 ? palette.accent : '#FFFFFF', 5 + i * 7), 0.9, 600, 'cover');
        idleLast({ idle: 'ripple', idleAmount: 1.6, idlePeriod: 1500, idlePhase: i * 500 });
        layers[layers.length - 1].depth = -0.6;
      });
      shape('core-glow', 'Halo', CX, 900, 420, 420, t, 'expand', { variant: 'circle', fill: palette.accent }, 0.22, 900);
      idleLast({ idle: 'breathe', idleAmount: 0.1, idlePeriod: 1500 });
      icon3d(CX, 900, 300, t + 200, 'zoomDepth', 1000);
      titleY = 1200;
      t += 900;
      break;
    }
    case 'radar': {
      const cy = 800;
      [220, 400, 580, 720].forEach((d, i) =>
        shape('radar-ring', 'Radar Ring', CX, cy, d, d, t + i * 80, 'expand', { variant: 'circle', fill: 'transparent', stroke: palette.accent, strokeWidth: 3 }, 0.45, 700));
      shape('cross', 'Crosshair', CX, cy, 720, 2, t + 300, 'wipe', { variant: 'rect', fill: alpha(palette.accent, 0.4) }, undefined, 600);
      shape('cross', 'Crosshair', CX, cy, 2, 720, t + 300, 'fade', { variant: 'rect', fill: alpha(palette.accent, 0.4) }, undefined, 600);
      image('sweep', 'Radar Sweep', CX, cy, 720, 720, t + 400, 'fade', radarSweepArt(palette.accent), undefined, 500);
      idleLast({ idle: 'spin', idlePeriod: 2400 });
      ([[640, 690], [420, 910], [760, 930], [470, 640]] as const).forEach(([x, y], i) => {
        shape('blip', 'Blip', x, y, 26, 26, t + 800 + i * 350, 'pop', { variant: 'circle', fill: palette.primary }, undefined, 300);
        idleLast({ idle: 'shimmer', idleAmount: 0.7, idlePeriod: 1200, idlePhase: i * 300 });
      });
      shape('radar-core', 'Radar Core', CX, cy, 26, 26, t, 'pop', { variant: 'circle', fill: palette.accent });
      titleY = 1260;
      t += 900;
      break;
    }
    case 'helix': {
      const per = 2600;
      for (let i = 0; i < 11; i++) {
        const y = 520 + i * 56, phase = i * 180;
        shape('helix-a', 'Helix Strand A', CX, y, 34, 34, t + i * 60, 'pop', { variant: 'circle', fill: palette.primary }, undefined, 400);
        idleLast({ idle: 'orbit', idleAmount: 150, idleSquash: 0.001, idlePeriod: per, idlePhase: phase });
        shape('helix-b', 'Helix Strand B', CX, y, 34, 34, t + i * 60, 'pop', { variant: 'circle', fill: palette.accent }, undefined, 400);
        idleLast({ idle: 'orbit', idleAmount: 150, idleSquash: 0.001, idlePeriod: per, idlePhase: phase + per / 2 });
        shape('rung', 'Helix Rung', CX, y, 300, 4, t + i * 60 + 200, 'fade', { variant: 'rect', fill: alpha(textColor, 0.12), borderRadius: 2 }, undefined, 400);
      }
      titleY = 1210;
      t += 900;
      break;
    }
    case 'stickies': {
      const notes: Array<[number, number, number, string, string]> = [
        [350, 640, -7, mix(palette.primary, '#FFFFFF', 0.55), 'big idea ✨'], [730, 630, 5, mix(palette.accent, '#FFFFFF', 0.5), 'call design'],
        [370, 990, 4, mix('#FFD60A', '#FFFFFF', 0.35), 'ship it!'], [720, 980, -6, mix('#64D2FF', '#FFFFFF', 0.4), 'team sync 3pm'],
      ];
      notes.forEach(([x, y, deg, c, note], i) => {
        const st = t + i * 200, a = (deg * Math.PI) / 180;
        shape('note', 'Sticky Note', x, y, 300, 300, st, 'stamp', { variant: 'rect', fill: c, borderRadius: 10 }, undefined, 600);
        tiltLast(deg);
        shape('tape', 'Tape', x - 0 * Math.cos(a) + 150 * Math.sin(a), y - 150 * Math.cos(a), 120, 36, st + 100, 'stamp', { variant: 'rect', fill: 'rgba(255,255,255,0.55)', borderRadius: 4 }, undefined, 500);
        tiltLast(deg - 3);
        text('note-text', 'Note Text', y, st + 150, 'stamp', { content: note, fontFamily: '"Instrument Serif", Georgia, serif', fontSize: 46, fontWeight: 400, color: '#1D1D1F' }, undefined, 600);
        layers[layers.length - 1].position.x = x;
        tiltLast(deg);
      });
      titleY = 1300;
      t += 4 * 200 + 300;
      break;
    }
    case 'filmstrip': {
      const deg = -6, a = (deg * Math.PI) / 180, cy = 820;
      const at = (dx: number, dy: number) => ({ x: CX + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) });
      const st = t;
      shape('strip', 'Film Strip', CX, cy, 1500, 340, st, 'enterRight', { variant: 'rect', fill: '#111114', borderRadius: 6 }, undefined, 1100);
      tiltLast(deg);
      for (let k = -6; k <= 6; k++) {
        for (const dy of [-138, 138]) {
          const p = at(k * 110, dy);
          shape('hole', 'Sprocket Hole', p.x, p.y, 40, 26, st, 'enterRight', { variant: 'rect', fill: 'rgba(255,255,255,0.85)', borderRadius: 5 }, undefined, 1100);
          tiltLast(deg);
        }
      }
      const fills = [mix(palette.primary, '#000', 0.2), palette.accent, palette.primary, mix(palette.accent, palette.primary, 0.5), mix(palette.primary, '#FFFFFF', 0.3)];
      [-440, -220, 0, 220, 440].forEach((dx, i) => {
        const p = at(dx, 0);
        shape('frame', 'Film Frame', p.x, p.y, 190, 210, st, 'enterRight', { variant: 'rect', fill: fills[i], borderRadius: 8 }, undefined, 1100);
        tiltLast(deg);
      });
      iconImg(spec.icon ?? 'play', CX, cy, 110, st + 1100, 'pop', '#FFFFFF');
      titleY = 1170;
      t += 1100;
      break;
    }
    case 'clock': {
      const cy = 800;
      const face = mix(palette.background, dark ? '#FFFFFF' : '#FFFFFF', dark ? 0.08 : 0.85);
      shape('face', 'Clock Face', CX, cy, 560, 560, t, 'pop', { variant: 'circle', fill: face, stroke: textColor, strokeWidth: 12 }, undefined, 700);
      for (let i = 0; i < 12; i++) {
        const ang = (i * 30 * Math.PI) / 180;
        shape('tick', 'Clock Tick', CX + Math.sin(ang) * 228, cy - Math.cos(ang) * 228, i % 3 ? 8 : 14, i % 3 ? 30 : 46, t + 200 + i * 35, 'pop',
          { variant: 'rect', fill: textColor, borderRadius: 4 }, undefined, 300);
        tiltLast(i * 30);
      }
      image('hand-h', 'Hour Hand', CX, cy, 560, 560, t + 500, 'spinIn', clockHandArt(textColor, 120, 18), undefined, 800);
      idleLast({ idle: 'spin', idlePeriod: 14000 });
      image('hand-m', 'Minute Hand', CX, cy, 560, 560, t + 550, 'spinIn', clockHandArt(textColor, 175, 12), undefined, 800);
      idleLast({ idle: 'spin', idlePeriod: 3000 });
      image('hand-s', 'Second Hand', CX, cy, 560, 560, t + 600, 'spinIn', clockHandArt(palette.primary, 195, 6), undefined, 800);
      idleLast({ idle: 'spin', idlePeriod: 1200 });
      titleY = 1220;
      t += 900;
      break;
    }
    case 'brush': {
      image('brush', 'Brush Stroke', CX, 900, 980, 280, t, 'wipe', brushArt(palette.primary, 4), undefined, 850);
      tiltLast(-4);
      ([[120, 760, 30], [170, 1020, 18], [960, 1040, 26], [930, 780, 16], [1000, 900, 12]] as const).forEach(([x, y, d], i) =>
        shape('splat', 'Paint Splat', x, y, d, d, t + 700 + i * 60, 'pop', { variant: 'circle', fill: palette.primary }, undefined, 300));
      titleY = 905;
      titleColor = readable('#FFFFFF', palette.primary, 3);
      titleEnter = 'rise';
      titleSize = Math.min(titleSize, fit(120, 800));
      taglineY = 1120;
      t += 650;
      break;
    }
    case 'balloons': {
      const cols = [palette.primary, palette.accent, hueShift(palette.primary, 120), hueShift(palette.accent, 140), mix(palette.primary, '#FFFFFF', 0.35)];
      ([[220, 620, 190], [390, 520, 210], [560, 600, 230], [730, 500, 200], [880, 640, 180]] as const).forEach(([x, y, w], i) => {
        image('balloon', 'Balloon', x, y, w, w * 2.1, t + i * 150, 'enterUp', balloonArt(cols[i]), undefined, 1500);
        idleLast({ idle: 'sway', idleAmount: 5, idlePeriod: 2800 + i * 300, idlePhase: i * 400 });
        layers[layers.length - 1].depth = 0.2 + (i % 3) * 0.2;
      });
      titleY = 1240;
      t += 1200;
      break;
    }
    case 'keycaps': {
      const chars = [...spec.appName.toUpperCase().replace(/\s+/g, '')].slice(0, 10);
      const gap = chars.length > 8 ? 8 : 12, k = Math.min(116, Math.floor((1000 - (chars.length - 1) * gap) / chars.length));
      const total = chars.length * (k + gap) - gap, x0 = CX - total / 2 + k / 2, y = 820;
      chars.forEach((c, i) => {
        const x = x0 + i * (k + gap), st = t + i * 110, last = i === chars.length - 1;
        const cap = last ? palette.primary : (dark ? '#2C2C30' : '#FFFFFF');
        shape('key-base', 'Key Base', x, y + 12, k, k, st, 'fade', { variant: 'rect', fill: last ? mix(palette.primary, '#000', 0.3) : (dark ? '#141416' : '#C9CBD1'), borderRadius: 18 }, undefined, 300);
        shape('key', 'Key', x, y, k, k, st, 'drop', { variant: 'rect', fill: cap, borderRadius: 18, stroke: 'rgba(0,0,0,0.06)', strokeWidth: 2 }, undefined, 600);
        text('key-letter', 'Key Letter', y - 2, st, 'drop', { content: c, fontFamily: 'Inter, sans-serif', fontSize: Math.round(k * 0.48), fontWeight: 700, color: readable(dark ? '#F5F5F7' : '#1D1D1F', cap, 3) }, undefined, 600);
        layers[layers.length - 1].position.x = x;
      });
      const sy = y + k + 70, sw = Math.min(900, Math.max(560, total));
      shape('space-base', 'Spacebar Base', CX, sy + 12, sw, 96, t + chars.length * 110, 'fade', { variant: 'rect', fill: dark ? '#141416' : '#C9CBD1', borderRadius: 18 }, undefined, 300);
      shape('space', 'Spacebar', CX, sy, sw, 96, t + chars.length * 110, 'drop', { variant: 'rect', fill: dark ? '#2C2C30' : '#FFFFFF', borderRadius: 18 }, undefined, 600);
      if (spec.tagline) text('space-text', 'Tagline', sy, t + chars.length * 110 + 300, 'typewriter', { content: spec.tagline, fontFamily: 'Inter, sans-serif', fontSize: 30, fontWeight: 500, color: dark ? '#C7C7CC' : '#6E6E73' }, undefined, 700);
      skipTitle = true; skipTagline = true;
      titleY = y; titleSize = k;
      t += chars.length * 110 + 600;
      break;
    }
    case 'polyglot': {
      // Voice orb with greetings in many languages fading in and out around it.
      const cy = 800;
      [0, 1].forEach(i => {
        shape('voice-ring', 'Voice Ring', CX, cy, 320, 320, t + i * 300, 'expand', { variant: 'circle', fill: 'transparent', stroke: palette.accent, strokeWidth: 4 }, 0.6, 700);
        idleLast({ idle: 'ripple', idleAmount: 0.9, idlePeriod: 2200, idlePhase: i * 1100 });
      });
      image('orb', 'Voice Orb', CX, cy, 300, 300, t, 'pop', sphereArt(palette.primary), undefined, 800);
      idleLast({ idle: 'breathe', idleAmount: 0.05, idlePeriod: 1600 });
      image('orb-wave', 'Orb Waveform', CX, cy, 200, 60, t + 500, 'wipe', waveformArt('#FFFFFF', 3, 18), 0.9, 500);
      idleLast({ idle: 'bounce', idleAmount: 0.4, idlePeriod: 560 });
      const hellos = ['Hello', 'வணக்கம்', 'Hola', 'नमस्ते', 'Bonjour', 'こんにちは', 'مرحبا', 'Olá'];
      hellos.forEach((word, i) => {
        const ang = (i / hellos.length) * Math.PI * 2 - Math.PI / 2;
        text('hello', 'Greeting', cy + Math.sin(ang) * 330, t + 400 + i * 160, 'blurIn', {
          content: word, fontFamily: 'Inter, "Noto Sans", sans-serif', fontSize: i % 2 ? 40 : 48, fontWeight: 600,
          color: i % 2 ? accentText : displayColor,
        }, 0.9, 600);
        layers[layers.length - 1].position.x = CX + Math.cos(ang) * 380;
        idleLast({ idle: 'shimmer', idleAmount: 0.75, idlePeriod: 2600, idlePhase: i * 330 });
        layers[layers.length - 1].depth = 0.3 + (i % 3) * 0.15;
      });
      titleY = 1270;
      t += 900;
      break;
    }
    case 'dotline': {
      const y = 980;
      shape('dot', 'Dot', CX, y, 26, 26, t, 'pop', { variant: 'circle', fill: palette.primary }, undefined, 500);
      shape('hairline', 'Hairline', CX, y, 560, 6, t + 350, 'wipe', { variant: 'rect', fill: alpha(textColor, 0.75), borderRadius: 3 }, undefined, 900);
      shape('end-dot', 'End Dot', CX + 280, y, 20, 20, t + 1150, 'pop', { variant: 'circle', fill: palette.accent }, undefined, 400);
      titleY = y - 90;
      titleEnter = 'rise';
      taglineY = y + 70;
      t += 600;
      break;
    }
    case 'corner': {
      // Swiss layout: everything hangs off a left margin.
      const left = 110;
      if (spec.icon) {
        iconImg(spec.icon, left + 45, 250, 90, t, 'pop', palette.primary);
      } else {
        shape('mark', 'Corner Mark', left + 45, 250, 90, 90, t, 'pop', { variant: 'circle', fill: palette.primary }, undefined, 500);
      }
      shape('rule', 'Margin Rule', left, 1100, 6, 260, t + 300, 'grow', { variant: 'rect', fill: palette.accent }, undefined, 700);
      const size = Math.round(Math.min(150, 840 / (name.length * (font.em - 0.02 + font.spacing))));
      text('title', 'Brand Name', 1560, t + 450, 'rise', { content: name, fontSize: size, letterSpacing: font.spacing, color: displayColor }, undefined, 800);
      layers[layers.length - 1].position.x = left + (name.length * size * (font.em - 0.04 + font.spacing)) / 2;
      if (spec.tagline) {
        const tg = spec.tagline;
        text('tagline', 'Tagline', 1560 + size * 0.75, t + 750, 'blurIn', { content: tg, fontFamily: 'Inter, sans-serif', fontSize: 30, fontWeight: 400, color: alpha(textColor, 0.7) }, 0.85, 700);
        layers[layers.length - 1].position.x = left + (tg.length * 30 * 0.52) / 2;
      }
      skipTitle = true; skipTagline = true;
      titleY = 1560; titleSize = size;
      loaderY = 1780;
      t += 900;
      break;
    }
  }

  // ---- title ----
  if (spec.titleMotion) titleEnter = spec.titleMotion;
  const glow = (layout === 'neon' || spec.motion === 'dramatic') && dark && layout !== 'card';
  if (!skipTitle) {
    text('title', 'Brand Name', titleY, t, titleEnter, {
      content: name, fontSize: titleSize, color: titleColor, letterSpacing: font.spacing,
      textShadow: titleShadow ?? (glow ? `0 0 28px ${alpha(primary, 0.75)}` : undefined),
    });
    t += motion.stagger;
  }

  // ---- divider ----
  if (divider) {
    shape('divider', 'Divider', CX, titleY + titleSize * 0.75, 140, 3, t, 'wipe',
      { variant: 'rect', fill: palette.accent }, undefined, 700);
    t += 120;
  }

  // ---- tagline ----
  if (spec.tagline && !skipTagline) {
    const upper = font.upper || layout === 'editorial' || layout === 'frame';
    const y = taglineY ?? titleY + titleSize * 0.75 + (divider ? 70 : 40);
    text('tagline', 'Tagline', y, t, motion.tagline, {
      content: upper ? spec.tagline.toUpperCase() : spec.tagline,
      fontFamily: spec.typography === 'mono' ? '"JetBrains Mono", monospace' : 'Inter, sans-serif',
      fontSize: upper ? 24 : 30, fontWeight: upper ? 600 : 400,
      color: taglineColor ?? (upper ? accentText : alpha(textColor, 0.72)),
      letterSpacing: upper ? 0.22 : 0.01,
    }, 0.85);
    t += motion.stagger;
  }

  // ---- loader ----
  const loaderStart = Math.min(t + 200, duration - 900);
  if (spec.loader === 'dots') {
    [-36, 0, 36].forEach((dx, i) => {
      shape('dot', `Loading Dot ${i + 1}`, CX + dx, loaderY, 12, 12, loaderStart, 'pop',
        { variant: 'circle', fill: palette.accent }, 0.85, 400);
      idleLast({ idle: 'float', idleAmount: 9, idlePeriod: 900, idlePhase: -i * 150 });
    });
  } else if (spec.loader === 'bar') {
    shape('track', 'Progress Track', CX, loaderY, 280, 4, loaderStart, 'fade',
      { variant: 'rect', fill: textColor, borderRadius: 2 }, 0.25, 300);
    shape('progress', 'Progress Fill', CX, loaderY, 280, 4, loaderStart + 150, 'wipe',
      { variant: 'rect', fill: palette.accent, borderRadius: 2 }, undefined, Math.max(600, duration - loaderStart - 600));
  }

  // ---- footer credit ----
  if (spec.footer) {
    text('footer', 'Footer Credit', 1810, Math.min(t + 300, duration - 800), 'rise', {
      content: spec.footer, fontFamily: 'Inter, sans-serif', fontSize: 24, fontWeight: 500,
      color: alpha(readable(palette.text, footerBg), 0.65), letterSpacing: 0.08,
    });
  }

  // ---- opening scene (transition) ----
  if (intro) {
    const cover = palette.primary;
    const ink = readable('#FFFFFF', cover, 2.2);
    const cy = 900;
    const scene = (layer: Omit<ShapeLayer, 'id' | 'type' | 'timeline' | 'animation'>, until: number, exit: AnimationType, exitMs: number, key = 'cover') => {
      layers.push({
        ...layer, id: uid(key), type: 'shape',
        timeline: { start: 0, duration: until + exitMs, easing: 'ease-out' },
        animation: { enter: 'none', exit, exitDuration: exitMs },
      } as ShapeLayer);
    };
    const coverProps: ShapeLayer['props'] = { variant: 'rect', fill: cover };
    let contentExit: AnimationType = 'fade';
    // Curtain/shutter: the mark fades just before the panels open.
    let contentUntil = intro - 150;
    let contentExitMs = 300;
    switch (spec.transition) {
      case 'iris':
        scene({ name: 'Intro Cover', position: { x: CX, y: cy }, size: { width: 2600, height: 2600 }, props: { variant: 'circle', fill: cover } }, intro, 'shrink', 700);
        contentExit = 'shrink'; contentUntil = intro; contentExitMs = 700;
        break;
      case 'zoom':
        scene({ name: 'Intro Cover', position: { x: CX, y: H / 2 }, size: { width: W, height: H }, props: coverProps }, intro, 'fade', 650);
        contentExit = 'zoomThrough'; contentUntil = intro; contentExitMs = 750;
        break;
      case 'curtain':
        scene({ name: 'Intro Curtain', position: { x: W / 4, y: H / 2 }, size: { width: W / 2 + 2, height: H }, props: coverProps }, intro, 'clearLeft', 750);
        scene({ name: 'Intro Curtain', position: { x: (W * 3) / 4, y: H / 2 }, size: { width: W / 2 + 2, height: H }, props: coverProps }, intro, 'clearRight', 750);
        break;
      case 'sweep':
        scene({ name: 'Intro Cover', position: { x: CX, y: H / 2 }, size: { width: W, height: H }, props: coverProps }, intro, 'clearUp', 750);
        contentExit = 'clearUp'; contentUntil = intro; contentExitMs = 750;
        break;
      case 'shutter':
        for (let i = 0; i < 6; i++) {
          scene({ name: 'Intro Shutter', position: { x: CX, y: 160 + i * 320 }, size: { width: W, height: 322 }, props: coverProps },
            intro + i * 70, i % 2 ? 'clearRight' : 'clearLeft', 650);
        }
        break;
      case 'blinds':
        for (let i = 0; i < 8; i++) {
          scene({ name: 'Intro Blind', position: { x: (W / 8) * (i + 0.5), y: H / 2 }, size: { width: W / 8 + 2, height: H }, props: coverProps },
            intro + i * 55, i % 2 ? 'clearDown' : 'clearUp', 700);
        }
        break;
      case 'diagonal': {
        // Two halves of the screen part along a rising diagonal.
        const th = (-35 * Math.PI) / 180, nx = -Math.sin(th), ny = Math.cos(th);
        [-1, 1].forEach(side => scene({
          name: 'Intro Half', position: { x: CX + side * nx * 800, y: H / 2 + side * ny * 800 }, size: { width: 3000, height: 1600 },
          rotation: -35, props: coverProps,
        } as Omit<ShapeLayer, 'id' | 'type' | 'timeline' | 'animation'>, intro, side < 0 ? 'clearUp' : 'clearDown', 750));
        break;
      }
      case 'bubbles':
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 4; c++) {
            const x = CX + (c - 1.5) * 290, y = H / 2 + (r - 3.5) * 290;
            const dist = Math.hypot(x - CX, y - H / 2);
            scene({ name: 'Intro Bubble', position: { x, y }, size: { width: 440, height: 440 }, props: { variant: 'circle', fill: cover } },
              intro + Math.round(dist * 0.35), 'shrink', 420);
          }
        }
        break;
      case 'split':
        scene({ name: 'Intro Half', position: { x: CX, y: H / 4 }, size: { width: W, height: H / 2 + 2 }, props: coverProps }, intro, 'clearUp', 750);
        scene({ name: 'Intro Half', position: { x: CX, y: (H * 3) / 4 }, size: { width: W, height: H / 2 + 2 }, props: coverProps }, intro, 'clearDown', 750);
        break;
      case 'tiles':
        for (let r = 0; r < 7; r++) {
          for (let c = 0; c < 4; c++) {
            const order = ((r * 4 + c) * 37) % 28;
            scene({ name: 'Intro Tile', position: { x: W / 8 + c * (W / 4), y: H / 14 + r * (H / 7) }, size: { width: W / 4 + 2, height: H / 7 + 2 }, props: coverProps },
              intro + order * 22, 'shrink', 380);
          }
        }
        break;
      case 'drop':
        scene({ name: 'Intro Cover', position: { x: CX, y: H / 2 }, size: { width: W, height: H }, props: coverProps }, intro, 'clearDown', 800);
        contentExit = 'clearDown'; contentUntil = intro; contentExitMs = 800;
        break;
    }
    // Brand mark on the opening scene.
    const markAnim = (enter: AnimationType, enterMs: number, start: number) => ({
      timeline: { start, duration: contentUntil + contentExitMs - start, easing: 'ease-out' as EasingType },
      animation: { enter, enterDuration: enterMs, exit: contentExit, exitDuration: contentExitMs },
    });
    if (spec.introMark === false) {
      // pure colour wipe — no mark on the opening screen
    } else if (spec.icon) {
      layers.push({
        id: uid('intro-mark'), name: 'Intro Mark', type: 'image', position: { x: CX, y: cy }, size: { width: 230, height: 230 },
        ...markAnim('pop', 650, 120), props: { src: glyphArt(spec.icon, ink, 1.6), alt: 'Intro mark', objectFit: 'contain' },
      } as ImageLayer);
    } else {
      layers.push({
        id: uid('intro-mark'), name: 'Intro Mark', type: 'text', position: { x: CX, y: cy },
        ...markAnim('pop', 650, 120),
        props: { content: letters, fontFamily: font.family, fontSize: 200, fontWeight: 800, color: ink, align: 'center' },
      } as TextLayer);
    }
    if (spec.introMark !== false) layers.push({
      id: uid('intro-name'), name: 'Intro Name', type: 'text', position: { x: CX, y: cy + 200 },
      ...markAnim('rise', 600, 380),
      props: { content: name, fontFamily: font.family, fontSize: Math.min(56, titleSize * 0.6), fontWeight: font.weight, color: ink, align: 'center', letterSpacing: font.spacing },
    } as TextLayer);
  }

  // ---- closing colour transition (hands off into the app) ----
  if (outroMs) {
    const oc = palette.primary;
    const from = duration - outroMs - 50;
    // Oversized so the panels still cover the screen when the camera pulls back at the end.
    const k = 1.6, OW = W * k, OH = H * k;
    const panel = (name: string, x: number, y: number, w: number, h: number, enter: AnimationType, start: number, props: ShapeLayer['props'], ms = 600) => {
      layers.push({
        id: uid('outro'), name, type: 'shape', position: { x, y }, size: { width: w, height: h },
        timeline: { start, duration: duration - start, easing: 'ease-in-out' },
        animation: { enter, enterDuration: ms, exit: 'none', exitDuration: 0 }, props,
      } as ShapeLayer);
    };
    if (spec.outro === 'wipe') panel('Outro Wipe', CX, H / 2, OW, OH, 'enterLeft', from, { variant: 'rect', fill: oc });
    else if (spec.outro === 'rise') panel('Outro Rise', CX, H / 2, OW, OH, 'enterUp', from, { variant: 'rect', fill: oc });
    else if (spec.outro === 'circle') panel('Outro Circle', CX, Math.max(700, Math.min(1100, titleY)), 3600, 3600, 'expand', from, { variant: 'circle', fill: oc });
    else if (spec.outro === 'fade') panel('Outro Fade', CX, H / 2, OW, OH, 'fade', from, { variant: 'rect', fill: oc });
    else if (spec.outro === 'blinds') {
      for (let i = 0; i < 6; i++) {
        panel('Outro Blind', CX - OW / 2 + (OW / 6) * (i + 0.5), H / 2, OW / 6 + 2, OH, i % 2 ? 'enterDown' : 'enterUp', from + i * 40, { variant: 'rect', fill: oc }, 450);
      }
    }
  }

  // ---- background ----
  const bgStyle = layout === 'neon' && spec.backgroundStyle === 'solid' ? 'radial' : spec.backgroundStyle;
  const background: Background = bgStyle === 'solid'
    ? { type: 'solid', color: palette.background }
    : {
        type: 'gradient',
        direction: bgStyle === 'radial' ? 'radial' : 'to-bottom',
        stops: [
          { color: bgStyle === 'radial' ? palette.backgroundEnd : palette.background, position: 0 },
          { color: bgStyle === 'radial' ? palette.background : palette.backgroundEnd, position: 100 },
        ],
      };

  const now = new Date().toISOString();
  return {
    id: `project-ai-${Date.now()}`,
    version: '1.0',
    name: `${spec.appName} — AI Splash`,
    description: (spec.rationale || prompt).slice(0, 480) || undefined,
    canvas: { width: W, height: H, fps: 30 },
    duration,
    background,
    // Full-screen backdrops and intro panels start locked so clicks on the canvas reach the real content.
    layers: layers.map((l, i) => ({
      ...l, zIndex: i, depth: l.depth ?? DEPTH_BY_NAME[l.name],
      ...(LOCKED_NAMES.has(l.name) || l.name.startsWith('Intro ') || l.name.startsWith('Outro ') ? { locked: true } : {}),
    })),
    spec,
    camera: spec.camera === 'none' ? undefined : {
      ...CAMERA_PRESETS[spec.camera],
      // With an opening transition the camera waits for it, and never starts wider than the frame
      // (the intro panels must keep covering the screen).
      ...(intro ? { delay: intro, startZoom: Math.max(1, CAMERA_PRESETS[spec.camera].startZoom) } : {}),
      focus: { x: CX, y: Math.max(700, Math.min(1000, titleY - 120)) },
    },
    createdAt: now,
    updatedAt: now,
  };
}
