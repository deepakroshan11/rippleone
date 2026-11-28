import type { IconName } from './icon-data';
import { glyphMarkup, mix, svgUri } from './splash-art';

/**
 * Shaded "3D" objects as SVG data URIs: lit with gradients, specular highlights
 * and contact shadows so they read as solid forms. Combined with the engine's
 * 3D motion (spin3d, tilt, tumble) and parallax depth they feel three-dimensional.
 */

export const OBJECTS_3D = ['sphere', 'cube', 'coin', 'torus', 'capsule', 'pyramid', 'planet'] as const;
export type Object3D = (typeof OBJECTS_3D)[number];

const light = (c: string, t: number) => mix(c, '#FFFFFF', t);
const dark = (c: string, t: number) => mix(c, '#000000', t);
/** Each data URI is its own SVG document, so fixed ids are unique enough (and deterministic for SSR). */
const id = (p: string) => p;

/** Glossy ball lit from the top-left. */
export function sphereArt(color: string): string {
  const g = id('g'), h = id('h'), r = id('r');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
<defs>
<radialGradient id="${g}" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="${light(color, 0.55)}"/><stop offset=".45" stop-color="${color}"/><stop offset="1" stop-color="${dark(color, 0.55)}"/></radialGradient>
<radialGradient id="${r}" cx="72%" cy="80%" r="40%"><stop offset="0" stop-color="${light(color, 0.35)}" stop-opacity=".55"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>
<filter id="${h}"><feGaussianBlur stdDeviation="6"/></filter>
</defs>
<circle cx="100" cy="100" r="92" fill="url(#${g})"/><circle cx="100" cy="100" r="92" fill="url(#${r})"/>
<ellipse cx="72" cy="58" rx="30" ry="18" fill="#fff" opacity=".65" filter="url(#${h})" transform="rotate(-30 72 58)"/>
</svg>`);
}

/** Isometric cube: lit top, mid left face, shaded right face. */
export function cubeArt(color: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 210">
<polygon points="100,12 184,60 100,108 16,60" fill="${light(color, 0.35)}"/>
<polygon points="16,60 100,108 100,200 16,152" fill="${color}"/>
<polygon points="184,60 100,108 100,200 184,152" fill="${dark(color, 0.3)}"/>
<polyline points="16,60 100,108 184,60" fill="none" stroke="${light(color, 0.6)}" stroke-width="2" opacity=".7"/>
<line x1="100" y1="108" x2="100" y2="200" stroke="${light(color, 0.2)}" stroke-width="2" opacity=".5"/>
</svg>`);
}

/** Minted coin with rim, inner ring and an embossed glyph. */
export function coinArt(color: string, icon?: IconName): string {
  const g = id('c'), e = id('e');
  const glyph = icon
    ? `<g transform="translate(100 100) scale(4.2) translate(-12 -12)" fill="none" stroke="${dark(color, 0.45)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${glyphMarkup(icon)}</g>`
    : '';
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
<defs>
<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(color, 0.55)}"/><stop offset=".35" stop-color="${color}"/><stop offset=".6" stop-color="${light(color, 0.25)}"/><stop offset="1" stop-color="${dark(color, 0.35)}"/></linearGradient>
<linearGradient id="${e}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${dark(color, 0.15)}"/><stop offset="1" stop-color="${dark(color, 0.55)}"/></linearGradient>
</defs>
<circle cx="104" cy="104" r="90" fill="url(#${e})"/>
<circle cx="98" cy="98" r="90" fill="url(#${g})"/>
<circle cx="98" cy="98" r="70" fill="none" stroke="${light(color, 0.45)}" stroke-width="5" opacity=".8"/>
<circle cx="98" cy="98" r="64" fill="none" stroke="${dark(color, 0.25)}" stroke-width="2" opacity=".6"/>
<g transform="translate(-2 -2)">${glyph}</g>
<path d="M40 70 A66 66 0 0 1 120 30" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".45"/>
</svg>`);
}

/** Tilted ring (torus seen at an angle). */
export function torusArt(color: string): string {
  const g = id('t');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 140">
<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light(color, 0.5)}"/><stop offset=".5" stop-color="${color}"/><stop offset="1" stop-color="${dark(color, 0.5)}"/></linearGradient></defs>
<ellipse cx="110" cy="70" rx="88" ry="42" fill="none" stroke="url(#${g})" stroke-width="30"/>
<ellipse cx="110" cy="62" rx="88" ry="40" fill="none" stroke="#fff" stroke-width="3" opacity=".35"/>
</svg>`);
}

/** Pill / capsule lit like a cylinder. */
export function capsuleArt(color: string): string {
  const g = id('p');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 240">
<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dark(color, 0.35)}"/><stop offset=".35" stop-color="${light(color, 0.45)}"/><stop offset=".6" stop-color="${color}"/><stop offset="1" stop-color="${dark(color, 0.45)}"/></linearGradient></defs>
<rect x="10" y="10" width="100" height="220" rx="50" fill="url(#${g})"/>
<rect x="34" y="30" width="14" height="120" rx="7" fill="#fff" opacity=".35"/>
</svg>`);
}

/** Square pyramid with two lit faces. */
export function pyramidArt(color: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 180">
<polygon points="100,10 20,150 100,172" fill="${light(color, 0.25)}"/>
<polygon points="100,10 180,150 100,172" fill="${dark(color, 0.3)}"/>
<line x1="100" y1="10" x2="100" y2="172" stroke="${light(color, 0.55)}" stroke-width="2" opacity=".6"/>
</svg>`);
}

/** Planet with a ring passing behind and in front of it. */
export function planetArt(color: string, ring: string): string {
  const g = id('pl'), rg = id('rg');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<defs>
<radialGradient id="${g}" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="${light(color, 0.45)}"/><stop offset=".5" stop-color="${color}"/><stop offset="1" stop-color="${dark(color, 0.6)}"/></radialGradient>
<linearGradient id="${rg}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dark(ring, 0.3)}"/><stop offset=".5" stop-color="${light(ring, 0.4)}"/><stop offset="1" stop-color="${dark(ring, 0.3)}"/></linearGradient>
<clipPath id="${g}b"><rect x="0" y="0" width="400" height="150"/></clipPath>
<clipPath id="${g}f"><rect x="0" y="150" width="400" height="150"/></clipPath>
</defs>
<ellipse cx="200" cy="150" rx="185" ry="48" fill="none" stroke="url(#${rg})" stroke-width="16" clip-path="url(#${g}b)" opacity=".85" transform="rotate(-12 200 150)"/>
<circle cx="200" cy="150" r="110" fill="url(#${g})"/>
<path d="M120 120 Q200 100 285 125" fill="none" stroke="${light(color, 0.3)}" stroke-width="10" opacity=".25"/>
<path d="M110 170 Q200 150 292 178" fill="none" stroke="${dark(color, 0.2)}" stroke-width="12" opacity=".25"/>
<ellipse cx="200" cy="150" rx="185" ry="48" fill="none" stroke="url(#${rg})" stroke-width="16" clip-path="url(#${g}f)" transform="rotate(-12 200 150)"/>
</svg>`);
}

/** App icon extruded into a thick slab with side depth and a glossy face. */
export function extrudedIconArt(icon: IconName | undefined, opts: { from: string; to: string; fg: string; letter?: string }): string {
  const b = id('b'), s = id('s');
  const side = Array.from({ length: 9 }, (_, i) =>
    `<rect x="56" y="${52 + (9 - i) * 4}" width="400" height="400" rx="100" fill="${dark(opts.to, 0.25 + i * 0.03)}"/>`).join('');
  const mark = icon
    ? `<g transform="translate(256 252) scale(8.6) translate(-12 -12)" fill="none" stroke="${opts.fg}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${glyphMarkup(icon)}</g>`
    : `<text x="256" y="300" text-anchor="middle" font-family="Outfit, Arial, sans-serif" font-weight="800" font-size="200" fill="${opts.fg}">${opts.letter || ''}</text>`;
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 540">
<defs>
<linearGradient id="${b}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(opts.from, 0.12)}"/><stop offset="1" stop-color="${opts.to}"/></linearGradient>
<linearGradient id="${s}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
${side}
<rect x="56" y="52" width="400" height="400" rx="100" fill="url(#${b})"/>
<rect x="56" y="52" width="400" height="400" rx="100" fill="url(#${s})"/>
<rect x="58" y="54" width="396" height="396" rx="98" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>
${mark}
</svg>`);
}

/** Frosted-glass panel (glassmorphism) with a light edge and sheen. */
export function glassArt(w: number, h: number, tint: string, darkBg: boolean): string {
  const g = id('gl');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${darkBg ? 0.22 : 0.75}"/><stop offset="1" stop-color="${tint}" stop-opacity="${darkBg ? 0.06 : 0.25}"/></linearGradient></defs>
<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="44" fill="url(#${g})" stroke="#fff" stroke-opacity="${darkBg ? 0.35 : 0.9}" stroke-width="3"/>
<path d="M30 ${h * 0.42} Q${w * 0.3} ${h * 0.12} ${w * 0.78} 30" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" opacity="${darkBg ? 0.08 : 0.35}"/>
</svg>`);
}

/** Soft elliptical contact shadow to ground a floating object. */
export function shadowArt(): string {
  const g = id('sh');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 50">
<defs><radialGradient id="${g}"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="100" cy="25" rx="100" ry="25" fill="url(#${g})"/>
</svg>`);
}

/** Dispatch by object kind. */
export function object3dArt(kind: Object3D, color: string, accent: string, icon?: IconName): string {
  switch (kind) {
    case 'sphere': return sphereArt(color);
    case 'cube': return cubeArt(color);
    case 'coin': return coinArt(color, icon);
    case 'torus': return torusArt(color);
    case 'capsule': return capsuleArt(color);
    case 'pyramid': return pyramidArt(color);
    case 'planet': return planetArt(color, accent);
  }
}

/** Thin elliptical orbit track (matches the engine's orbit idle with idleSquash). */
export function orbitPathArt(color: string, rx: number, ry: number): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rx * 2 + 20} ${ry * 2 + 20}">
<ellipse cx="${rx + 10}" cy="${ry + 10}" rx="${rx}" ry="${ry}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="2 14" stroke-linecap="round"/>
</svg>`);
}
