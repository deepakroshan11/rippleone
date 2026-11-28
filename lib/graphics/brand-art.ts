import { mix, svgUri } from './splash-art';

/**
 * Brand-intro artwork: organic blobs and gateway arches. Deterministic (seeded) so
 * server and browser renders match, and smooth enough to read as hand-drawn.
 */

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5;
    s = Math.imul(s ^ (s >>> 13), 0x297a2d39);
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
  };
}

/** Closed smooth path through points (Catmull-Rom converted to cubic Béziers). */
function smoothPath(pts: Array<[number, number]>): string {
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d}Z`;
}

/** Organic blob with a two-tone gradient and a soft glossy highlight. */
export function blobArt(from: string, to: string, seed: number, glossy = true): string {
  const r = rand(seed);
  const n = 7;
  const pts: Array<[number, number]> = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + r() * 0.35;
    const rad = 150 + r() * 42;
    return [200 + Math.cos(a) * rad, 200 + Math.sin(a) * rad];
  });
  const path = smoothPath(pts);
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs>
<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(from, '#FFFFFF', 0.12)}"/><stop offset="1" stop-color="${to}"/></linearGradient>
<radialGradient id="h" cx="34%" cy="28%" r="45%"><stop offset="0" stop-color="#fff" stop-opacity="${glossy ? 0.45 : 0}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>
<path d="${path}" fill="url(#b)"/><path d="${path}" fill="url(#h)"/>
</svg>`);
}

/** Gateway arch (rectangle with a semicircular top) with a vertical gradient. */
export function archArt(color: string, glow: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420">
<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(color, glow, 0.35)}"/><stop offset="1" stop-color="${color}"/></linearGradient></defs>
<path d="M0 420 V150 A150 150 0 0 1 300 150 V420 Z" fill="url(#a)"/>
</svg>`);
}

/** One ribbon stroke of a letter: a pill of exact size with a gradient along its length. */
export function ribbonArt(w: number, h: number, from: string, to: string): string {
  const W = Math.max(h, Math.round(w)), H = Math.round(h);
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<rect x="0" y="0" width="${W}" height="${H}" rx="${H / 2}" fill="url(#r)"/><rect x="0" y="0" width="${W}" height="${H}" rx="${H / 2}" fill="url(#s)"/>
</svg>`);
}

/** A friendly blob mascot: glossy body, big eyes with glints, smile and blush. */
export function mascotArt(body: string, cheek: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 420">
<defs>
<radialGradient id="g" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="${mix(body, '#FFFFFF', 0.35)}"/><stop offset=".6" stop-color="${body}"/><stop offset="1" stop-color="${mix(body, '#000000', 0.3)}"/></radialGradient>
</defs>
<ellipse cx="140" cy="392" rx="46" ry="22" fill="${mix(body, '#000000', 0.25)}"/>
<ellipse cx="260" cy="392" rx="46" ry="22" fill="${mix(body, '#000000', 0.25)}"/>
<path d="M200 40 C320 40 370 140 370 240 C370 340 300 390 200 390 C100 390 30 340 30 240 C30 140 80 40 200 40 Z" fill="url(#g)"/>
<ellipse cx="150" cy="96" rx="50" ry="26" fill="#fff" opacity=".35" transform="rotate(-24 150 96)"/>
<circle cx="140" cy="210" r="44" fill="#fff"/><circle cx="260" cy="210" r="44" fill="#fff"/>
<circle cx="150" cy="218" r="24" fill="#1A1A1A"/><circle cx="250" cy="218" r="24" fill="#1A1A1A"/>
<circle cx="158" cy="208" r="8" fill="#fff"/><circle cx="258" cy="208" r="8" fill="#fff"/>
<ellipse cx="104" cy="278" rx="26" ry="15" fill="${cheek}" opacity=".55"/><ellipse cx="296" cy="278" rx="26" ry="15" fill="${cheek}" opacity=".55"/>
<path d="M168 290 Q200 326 232 290" fill="none" stroke="#1A1A1A" stroke-width="12" stroke-linecap="round"/>
</svg>`);
}

/** Smile swoosh drawn under a wordmark, ending in a dot. */
export function swooshArt(color: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 160">
<path d="M24 36 Q300 190 586 42" fill="none" stroke="${color}" stroke-width="24" stroke-linecap="round"/>
<circle cx="604" cy="34" r="20" fill="${color}"/>
</svg>`);
}

/** Metallic embossed badge (shield) holding a letter — premium dark-mode brands. */
export function metalBadgeArt(letter: string, tint: string): string {
  const shield = 'M200 20 L360 80 V220 C360 320 290 390 200 420 C110 390 40 320 40 220 V80 Z';
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 440">
<defs>
<linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(tint, '#FFFFFF', 0.75)}"/><stop offset=".35" stop-color="${mix(tint, '#8A8A8A', 0.55)}"/><stop offset=".55" stop-color="${mix(tint, '#FFFFFF', 0.6)}"/><stop offset="1" stop-color="${mix(tint, '#2A2A2A', 0.6)}"/></linearGradient>
<linearGradient id="e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient>
</defs>
<path d="${shield}" fill="url(#m)"/>
<path d="${shield}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4"/>
<path d="M200 52 L332 102 V220 C332 304 274 362 200 388 C126 362 68 304 68 220 V102 Z" fill="url(#e)"/>
<text x="203" y="283" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="190" fill="#fff" fill-opacity=".35">${letter}</text>
<text x="200" y="280" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="190" fill="${mix(tint, '#1A1A1A', 0.55)}">${letter}</text>
</svg>`);
}

// ---------- letter skeletons for the ribbon monogram (unit box, y down) ----------
type Pt = [number, number];
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 8): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });

/** Each letter is a list of strokes; each stroke is a polyline drawn as overlapping ribbons. */
export const LETTER_STROKES: Record<string, Pt[][]> = {
  A: [[[0.06, 1], [0.5, 0]], [[0.5, 0], [0.94, 1]], [[0.26, 0.64], [0.74, 0.64]]],
  B: [[[0.14, 1], [0.14, 0]], [[0.14, 0], [0.56, 0], ...arc(0.56, 0.24, 0.26, 0.24, -90, 90, 5).slice(1), [0.14, 0.48]], [[0.14, 0.48], [0.6, 0.48], ...arc(0.6, 0.74, 0.28, 0.26, -90, 90, 5).slice(1), [0.14, 1]]],
  C: [arc(0.55, 0.5, 0.45, 0.5, -40, -320, 16)],
  D: [[[0.14, 1], [0.14, 0]], [[0.14, 0], [0.42, 0], ...arc(0.42, 0.5, 0.46, 0.5, -90, 90, 12).slice(1), [0.14, 1]]],
  E: [[[0.86, 0], [0.14, 0]], [[0.14, 0], [0.14, 1]], [[0.14, 1], [0.86, 1]], [[0.14, 0.5], [0.7, 0.5]]],
  F: [[[0.86, 0], [0.14, 0]], [[0.14, 0], [0.14, 1]], [[0.14, 0.5], [0.7, 0.5]]],
  G: [arc(0.52, 0.5, 0.45, 0.5, -40, -330, 16), [[0.95, 0.56], [0.6, 0.56]]],
  H: [[[0.12, 0], [0.12, 1]], [[0.88, 0], [0.88, 1]], [[0.12, 0.5], [0.88, 0.5]]],
  I: [[[0.5, 0], [0.5, 1]]],
  J: [[[0.78, 0], [0.78, 0.66], ...arc(0.48, 0.66, 0.3, 0.32, 0, 180, 6).slice(1)]],
  K: [[[0.14, 0], [0.14, 1]], [[0.86, 0], [0.14, 0.6]], [[0.38, 0.42], [0.9, 1]]],
  L: [[[0.16, 0], [0.16, 1]], [[0.16, 1], [0.86, 1]]],
  M: [[[0.06, 1], [0.06, 0]], [[0.06, 0], [0.5, 0.64]], [[0.5, 0.64], [0.94, 0]], [[0.94, 0], [0.94, 1]]],
  N: [[[0.1, 1], [0.1, 0]], [[0.1, 0], [0.9, 1]], [[0.9, 1], [0.9, 0]]],
  O: [arc(0.5, 0.5, 0.46, 0.5, -90, 270, 22)],
  P: [[[0.14, 1], [0.14, 0]], [[0.14, 0], [0.56, 0], ...arc(0.56, 0.27, 0.3, 0.27, -90, 90, 6).slice(1), [0.14, 0.54]]],
  Q: [arc(0.5, 0.48, 0.46, 0.48, -90, 270, 22), [[0.6, 0.72], [0.94, 1]]],
  R: [[[0.14, 1], [0.14, 0]], [[0.14, 0], [0.56, 0], ...arc(0.56, 0.27, 0.3, 0.27, -90, 90, 6).slice(1), [0.14, 0.54]], [[0.46, 0.54], [0.88, 1]]],
  S: [[[0.86, 0.12], [0.62, 0], [0.34, 0], [0.13, 0.13], [0.16, 0.37], [0.5, 0.5], [0.84, 0.63], [0.87, 0.87], [0.66, 1], [0.36, 1], [0.12, 0.88]]],
  T: [[[0.06, 0], [0.94, 0]], [[0.5, 0], [0.5, 1]]],
  U: [[[0.12, 0], [0.12, 0.6], ...arc(0.5, 0.6, 0.38, 0.4, 180, 0, 12).slice(1), [0.88, 0]]],
  V: [[[0.06, 0], [0.5, 1]], [[0.5, 1], [0.94, 0]]],
  W: [[[0.02, 0], [0.26, 1]], [[0.26, 1], [0.5, 0.34]], [[0.5, 0.34], [0.74, 1]], [[0.74, 1], [0.98, 0]]],
  X: [[[0.1, 0], [0.9, 1]], [[0.9, 0], [0.1, 1]]],
  Y: [[[0.08, 0], [0.5, 0.5]], [[0.92, 0], [0.5, 0.5]], [[0.5, 0.5], [0.5, 1]]],
  Z: [[[0.1, 0], [0.9, 0]], [[0.9, 0], [0.1, 1]], [[0.1, 1], [0.9, 1]]],
};
