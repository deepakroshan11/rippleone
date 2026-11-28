import type { SplashSpec } from '@/lib/ai/splash-spec';

/**
 * Colour variants for a template palette: the original, its light/dark
 * counterpart, two hue-shifted siblings and a monochrome version. Text contrast
 * is re-checked by the layout engine, so every variant stays readable.
 */

export type Palette = SplashSpec['palette'];
export interface PaletteVariant { name: string; palette: Palette }

const clamp = (v: number) => Math.min(1, Math.max(0, v));

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function toHex(r: number, g: number, b: number): string {
  const h = (v: number) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${h(r)}${h(g)}${h(b)}`;
}
function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = toRgb(hex);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex(f(0), f(8), f(4));
}
function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = toRgb(a), [r2, g2, b2] = toRgb(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}
function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const HUE_NAMES: Array<[number, string]> = [
  [15, 'Red'], [40, 'Orange'], [62, 'Gold'], [150, 'Green'], [185, 'Teal'], [215, 'Sky'],
  [245, 'Blue'], [275, 'Indigo'], [305, 'Violet'], [335, 'Pink'], [360, 'Red'],
];
/** Human name for a colour, e.g. "Teal" or "Graphite". */
export function colourName(hex: string): string {
  const [h, s, l] = toHsl(hex);
  if (s < 0.15) return l > 0.85 ? 'White' : l < 0.2 ? 'Black' : 'Graphite';
  return HUE_NAMES.find(([limit]) => h < limit)?.[1] ?? 'Red';
}

/** Same hue/saturation, lightness tuned so perceived brightness matches `target`. */
function withLuminance(h: number, s: number, target: number): string {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (luminance(fromHsl(h, s, mid)) < target) lo = mid; else hi = mid;
  }
  return fromHsl(h, s, (lo + hi) / 2);
}

function rotate(p: Palette, deg: number): Palette {
  // Hue-rotate but keep each colour's luminance, so contrast between them is unchanged.
  const turn = (hex: string) => {
    const [h, s] = toHsl(hex);
    return s < 0.12 ? hex : withLuminance((h + deg + 360) % 360, s, luminance(hex));
  };
  return {
    background: turn(p.background), backgroundEnd: turn(p.backgroundEnd),
    primary: turn(p.primary), accent: turn(p.accent), text: turn(p.text),
  };
}

function flipMode(p: Palette): Palette {
  const dark = luminance(p.background) < 0.35;
  if (dark) {
    const primary = luminance(p.primary) > 0.55 ? mixHex(p.primary, '#000000', 0.35) : p.primary;
    return {
      background: mixHex('#FFFFFF', p.primary, 0.05), backgroundEnd: mixHex('#FFFFFF', p.primary, 0.13),
      primary, accent: p.accent, text: mixHex('#111114', p.primary, 0.15),
    };
  }
  const primary = luminance(p.primary) < 0.12 ? mixHex(p.primary, '#FFFFFF', 0.45) : p.primary;
  return {
    background: mixHex('#0B0B10', p.primary, 0.1), backgroundEnd: mixHex('#0B0B10', p.primary, 0.24),
    primary, accent: p.accent, text: '#F8FAFC',
  };
}

function mono(p: Palette): Palette {
  return luminance(p.background) < 0.35
    ? { background: '#0A0A0B', backgroundEnd: '#1C1C1F', primary: '#F5F5F7', accent: '#A1A1AA', text: '#FAFAFA' }
    : { background: '#FAFAFA', backgroundEnd: '#EFEFF1', primary: '#111113', accent: '#71717A', text: '#111113' };
}

export function paletteVariants(p: Palette): PaletteVariant[] {
  const dark = luminance(p.background) < 0.35;
  const list: Palette[] = [p, flipMode(p), rotate(p, 135), rotate(p, -105), mono(p)];
  return list.map((palette, i) => ({
    palette,
    name: i === 0 ? 'Original' : i === 1 ? (dark ? 'Light' : 'Dark') : i === 4 ? 'Mono' : colourName(palette.primary),
  }));
}

/** The spec for variant `index` (0 = original). */
export function specVariant(spec: SplashSpec, index: number): SplashSpec {
  if (!index) return spec;
  const v = paletteVariants(spec.palette)[index];
  return v ? { ...spec, palette: v.palette } : spec;
}

/** Rotate one colour's hue, keeping its perceived brightness (for extra brand colours). */
export function hueShift(hex: string, deg: number): string {
  const [h, s] = toHsl(hex);
  if (s < 0.12) return hex;
  return withLuminance((h + deg + 360) % 360, Math.max(s, 0.55), luminance(hex));
}
