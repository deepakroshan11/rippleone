import { mix, svgUri } from './splash-art';

/**
 * One-off scene artwork for the "fresh concepts" layouts: record disc, voice waveform,
 * ECG line, aperture blade, liquid wave, radar sweep, brush stroke, balloon, clock hand,
 * warp streaks. All deterministic (no Math.random) so server and browser renders match.
 */

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5;
    s = Math.imul(s ^ (s >>> 13), 0x297a2d39);
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
  };
}

/** Vinyl / recording disc with grooves, a coloured label and a REC dot. */
export function discArt(label: string, rec: string): string {
  const grooves = Array.from({ length: 9 }, (_, i) =>
    `<circle cx="200" cy="200" r="${178 - i * 11}" fill="none" stroke="#fff" stroke-opacity="${0.05 + (i % 3) * 0.025}" stroke-width="2"/>`).join('');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><radialGradient id="d" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#3a3a3f"/><stop offset="1" stop-color="#0c0c0e"/></radialGradient>
<linearGradient id="sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient></defs>
<circle cx="200" cy="200" r="192" fill="url(#d)"/>${grooves}
<circle cx="200" cy="200" r="192" fill="url(#sh)"/>
<circle cx="200" cy="200" r="70" fill="${label}"/>
<circle cx="200" cy="200" r="70" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="3"/>
<circle cx="200" cy="200" r="9" fill="#0c0c0e"/>
<circle cx="236" cy="170" r="13" fill="${rec}"/>
<text x="200" y="248" text-anchor="middle" font-family="JetBrains Mono, monospace" font-weight="700" font-size="22" fill="#0c0c0e" opacity=".75">REC</text>
</svg>`);
}

/** Speech-like waveform: dense bars with a natural amplitude envelope. */
export function waveformArt(color: string, seed = 7, bars = 64): string {
  const r = seeded(seed);
  const w = 1000, h = 220, gap = w / bars;
  const rects = Array.from({ length: bars }, (_, i) => {
    const env = Math.sin((i / (bars - 1)) * Math.PI) ** 0.6;
    const amp = Math.max(0.08, env * (0.35 + r() * 0.65));
    const bh = amp * h;
    return `<rect x="${(i * gap + gap * 0.2).toFixed(1)}" y="${((h - bh) / 2).toFixed(1)}" width="${(gap * 0.6).toFixed(1)}" height="${bh.toFixed(1)}" rx="${(gap * 0.3).toFixed(1)}" fill="${color}"/>`;
  }).join('');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${rects}</svg>`);
}

/** Heartbeat (ECG) trace across the screen. */
export function ecgArt(color: string): string {
  const d = 'M0 150 H330 L360 150 L380 110 L400 150 L430 150 L455 20 L485 270 L510 150 L560 150 L585 125 L610 150 H1000';
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 300">
<path d="${d}" fill="none" stroke="${color}" stroke-width="22" stroke-opacity=".18" stroke-linejoin="round" stroke-linecap="round"/>
<path d="${d}" fill="none" stroke="${color}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`);
}

/** One camera aperture blade (rotated six times around the lens). */
export function bladeArt(color: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(color, '#FFFFFF', 0.25)}"/><stop offset="1" stop-color="${mix(color, '#000000', 0.35)}"/></linearGradient></defs>
<path d="M150 150 L300 60 Q300 200 210 300 Z" fill="url(#b)" stroke="#000" stroke-opacity=".25" stroke-width="3"/>
</svg>`);
}

/** Liquid body with a wavy top edge, for rising-fill intros. */
export function liquidArt(top: string, bottom: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1400" preserveAspectRatio="none">
<defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
<path d="M0 90 C180 20 360 20 540 90 S900 160 1080 90 V1400 H0 Z" fill="url(#l)"/>
<path d="M0 90 C180 20 360 20 540 90 S900 160 1080 90" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="10"/>
</svg>`);
}

/** Radar sweep wedge fading behind the beam (rotates around its own centre). */
export function radarSweepArt(color: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
<defs><linearGradient id="s" x1="1" y1="0" x2="0" y2="0.6"><stop offset="0" stop-color="${color}" stop-opacity=".55"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
<path d="M300 300 L300 20 A280 280 0 0 1 498 102 Z" fill="url(#s)"/>
<line x1="300" y1="300" x2="300" y2="20" stroke="${color}" stroke-width="5" stroke-linecap="round"/>
</svg>`);
}

/** A loose, hand-painted brush stroke with ragged edges and dry-brush streaks. */
export function brushArt(color: string, seed = 3): string {
  const r = seeded(seed);
  const top = Array.from({ length: 14 }, (_, i) => `${30 + i * 70} ${40 + r() * 30}`).join(' L');
  const bot = Array.from({ length: 14 }, (_, i) => `${940 - i * 70} ${220 + r() * 30}`).join(' L');
  const streaks = Array.from({ length: 6 }, (_, i) =>
    `<path d="M${40 + r() * 80} ${80 + i * 24} Q500 ${70 + i * 24 + r() * 20} ${880 + r() * 80} ${84 + i * 24}" stroke="#fff" stroke-opacity=".12" stroke-width="${3 + r() * 4}" fill="none"/>`).join('');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 280">
<path d="M10 140 Q0 60 ${top} Q1000 60 990 150 Q1000 230 ${bot} Q0 240 10 140 Z" fill="${color}"/>${streaks}
</svg>`);
}

/** Party balloon with a highlight, knot and curly string. */
export function balloonArt(color: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 420">
<defs><radialGradient id="g" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${mix(color, '#FFFFFF', 0.45)}"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${mix(color, '#000000', 0.3)}"/></radialGradient></defs>
<path d="M100 250 C40 250 10 190 10 130 C10 60 50 10 100 10 C150 10 190 60 190 130 C190 190 160 250 100 250 Z" fill="url(#g)"/>
<path d="M92 252 L108 252 L100 266 Z" fill="${mix(color, '#000000', 0.3)}"/>
<ellipse cx="68" cy="70" rx="18" ry="30" fill="#fff" opacity=".45" transform="rotate(-20 68 70)"/>
<path d="M100 266 C80 300 120 320 100 350 C82 378 116 392 100 418" fill="none" stroke="${mix(color, '#000000', 0.4)}" stroke-width="3"/>
</svg>`);
}

/** Clock hand drawn from the centre of a square, so rotating the square pivots the hand. */
export function clockHandArt(color: string, length: number, width: number): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<rect x="${200 - width / 2}" y="${200 - length}" width="${width}" height="${length + 18}" rx="${width / 2}" fill="${color}"/>
<circle cx="200" cy="200" r="${width}" fill="${color}"/>
</svg>`);
}

/** Radial warp streaks (hyperspace) — scaled outward repeatedly for a warp-speed rush. */
export function warpArt(color: string, seed = 5): string {
  const r = seeded(seed);
  const lines = Array.from({ length: 70 }, () => {
    const a = r() * Math.PI * 2, r0 = 60 + r() * 260, len = 40 + r() * 160;
    const x1 = 540 + Math.cos(a) * r0, y1 = 960 + Math.sin(a) * r0;
    const x2 = 540 + Math.cos(a) * (r0 + len), y2 = 960 + Math.sin(a) * (r0 + len);
    return `<line x1="${x1.toFixed(0)}" y1="${y1.toFixed(0)}" x2="${x2.toFixed(0)}" y2="${y2.toFixed(0)}" stroke="${color}" stroke-width="${(2 + r() * 4).toFixed(1)}" stroke-linecap="round" stroke-opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
  }).join('');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">${lines}</svg>`);
}

/** 5×7 pixel font for pixel-art monograms ("#" = lit pixel). */
export const PIXEL_FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
};

/** Dark brick wall (behind neon signs). */
export function brickArt(tint: string): string {
  const rows = Array.from({ length: 24 }, (_, r) => Array.from({ length: 6 }, (_, c) => {
    const x = c * 200 - (r % 2 ? 100 : 0), y = r * 82;
    return `<rect x="${x + 4}" y="${y + 4}" width="192" height="74" rx="6" fill="${tint}" fill-opacity="${(0.05 + ((r * 7 + c * 3) % 5) * 0.012).toFixed(3)}"/>`;
  }).join('')).join('');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" preserveAspectRatio="xMidYMid slice">${rows}</svg>`);
}

/** Glowing neon tube rectangle. */
export function neonRectArt(color: string, w: number, h: number): string {
  const W = w + 80, H = h + 80;
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
<defs><filter id="g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter></defs>
<rect x="40" y="40" width="${w}" height="${h}" rx="40" fill="none" stroke="${color}" stroke-width="18" filter="url(#g)" opacity=".9"/>
<rect x="40" y="40" width="${w}" height="${h}" rx="40" fill="none" stroke="${mix(color, '#FFFFFF', 0.65)}" stroke-width="7"/>
</svg>`);
}
