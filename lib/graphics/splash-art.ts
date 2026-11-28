import { ICON_DATA, type IconName } from './icon-data';

/**
 * Procedural vector art for splash screens, returned as SVG data URIs so they
 * work as ordinary image layers in the preview, editor and HTML/React exports.
 */

export const PATTERNS = ['none', 'rays', 'blobs', 'aurora', 'waves', 'dots', 'stripes', 'rings', 'doodles'] as const;
export type PatternName = (typeof PATTERNS)[number];

/** Compact SVG data URI: single quotes, collapsed whitespace, only unsafe characters escaped. */
export const svgUri = (svg: string) => 'data:image/svg+xml,' + svg
  .replace(/\s+/g, ' ').replace(/> </g, '><').replace(/"/g, "'")
  .replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').trim();

// ---------- colour ----------
function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Mix two #RRGGBB colours (t=0 -> a, t=1 -> b). */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`;
}

// ---------- icons ----------
export function glyphMarkup(icon: IconName): string {
  return (ICON_DATA[icon] as Array<[string, Record<string, string | number>]>)
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
    .join('');
}
const stroke = (color: string, width: number) =>
  `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;

/** A bare line icon in one colour (square image). */
export function glyphArt(icon: IconName, color: string, strokeWidth = 1.8): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g ${stroke(color, strokeWidth)}>${glyphMarkup(icon)}</g></svg>`);
}

/** A glossy app-icon tile: gradient body, top sheen, soft shadow, white glyph. */
export function appIconArt(icon: IconName, opts: { shape: 'squircle' | 'circle'; from: string; to: string; fg: string }): string {
  const body = (fill: string) => opts.shape === 'circle'
    ? `<circle cx="256" cy="240" r="200" fill="${fill}"/>`
    : `<rect x="56" y="40" width="400" height="400" rx="96" fill="${fill}"/>`;
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${opts.from}"/><stop offset="1" stop-color="${opts.to}"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient>
<filter id="d" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="22" stdDeviation="22" flood-color="#000" flood-opacity=".28"/></filter>
</defs>
<g filter="url(#d)">${body('url(#b)')}</g>${body('url(#s)')}
<g transform="translate(256 240) scale(8.6) translate(-12 -12)" ${stroke(opts.fg, 1.7)}>${glyphMarkup(icon)}</g>
</svg>`);
}

// ---------- background patterns (1080 x 1920) ----------
const RELATED: Partial<Record<IconName, IconName[]>> = {
  'utensils': ['pizza', 'coffee', 'croissant', 'salad'],
  'pizza': ['utensils', 'coffee', 'croissant', 'salad'],
  'shopping-basket': ['leaf', 'salad', 'croissant', 'shopping-cart'],
  'shopping-bag': ['tag', 'gift', 'shopping-cart', 'package'],
  'message-circle': ['heart', 'send', 'camera', 'star'],
  'heart': ['message-circle', 'star', 'gift', 'sparkle'],
  'book-open': ['graduation-cap', 'puzzle', 'lightbulb', 'star'],
  'plane': ['map-pin', 'compass', 'globe', 'sun'],
  'music': ['headphones', 'mic', 'radio', 'play'],
  'gamepad-2': ['trophy', 'zap', 'star', 'swords'],
  'party-popper': ['gift', 'star', 'sparkle', 'balloon'],
};

export function patternArt(
  pattern: PatternName,
  c: { primary: string; accent: string; text: string; dark: boolean; icon?: IconName },
): string | null {
  const ink = c.dark ? '#FFFFFF' : c.text;
  const cx = 540, cy = 860;
  let body = '';
  switch (pattern) {
    case 'none':
      return null;
    case 'rays': {
      const n = 36, r = 2300;
      const wedges = Array.from({ length: n / 2 }, (_, i) => {
        const a1 = ((i * 2) / n) * Math.PI * 2, a2 = ((i * 2 + 1) / n) * Math.PI * 2;
        const p = (a: number) => `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
        return `M${cx} ${cy}L${p(a1)}L${p(a2)}Z`;
      }).join('');
      body = `<defs><radialGradient id="f" cx="${cx}" cy="${cy}" r="1100" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${ink}" stop-opacity=".16"/><stop offset="1" stop-color="${ink}" stop-opacity=".03"/></radialGradient></defs>
<path d="${wedges}" fill="url(#f)"><animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="90s" repeatCount="indefinite"/></path>`;
      break;
    }
    case 'blobs': {
      const o = c.dark ? 0.5 : 0.38;
      body = `<defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="120"/></filter></defs>
<g filter="url(#b)">
<circle cx="180" cy="320" r="380" fill="${c.primary}" opacity="${o}"><animate attributeName="cx" values="180;320;180" dur="14s" repeatCount="indefinite"/></circle>
<circle cx="940" cy="760" r="340" fill="${c.accent}" opacity="${o}"><animate attributeName="cy" values="760;600;760" dur="12s" repeatCount="indefinite"/></circle>
<circle cx="380" cy="1640" r="440" fill="${c.primary}" opacity="${o * 0.8}"><animate attributeName="cx" values="380;620;380" dur="16s" repeatCount="indefinite"/></circle>
</g>`;
      break;
    }
    case 'aurora': {
      const o = c.dark ? 0.55 : 0.4;
      body = `<defs><filter id="a" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="140"/></filter></defs>
<g filter="url(#a)">
<ellipse cx="260" cy="60" rx="520" ry="300" fill="${c.primary}" opacity="${o}"><animate attributeName="rx" values="520;640;520" dur="11s" repeatCount="indefinite"/></ellipse>
<ellipse cx="860" cy="220" rx="420" ry="260" fill="${c.accent}" opacity="${o * 0.85}"><animate attributeName="cx" values="860;760;860" dur="13s" repeatCount="indefinite"/></ellipse>
<ellipse cx="540" cy="1900" rx="700" ry="240" fill="${c.primary}" opacity="${o * 0.6}"/>
</g>`;
      break;
    }
    case 'waves': {
      const wave = (y: number, amp: number, o: number, colour: string) =>
        `<path d="M0 ${y} C 270 ${y - amp} 540 ${y + amp} 810 ${y} S 1080 ${y - amp} 1080 ${y} V1920 H0 Z" fill="${colour}" opacity="${o}"/>`;
      body = wave(1430, 90, 0.12, c.primary) + wave(1560, 70, 0.16, c.accent) + wave(1700, 60, 0.22, c.primary);
      break;
    }
    case 'dots': {
      body = `<defs>
<pattern id="p" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="22" cy="22" r="3" fill="${ink}" opacity="${c.dark ? 0.22 : 0.18}"/></pattern>
<radialGradient id="m" cx="${cx}" cy="${cy}" r="900" gradientUnits="userSpaceOnUse"><stop offset=".35" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient>
<mask id="k"><rect width="1080" height="1920" fill="url(#m)"/></mask></defs>
<rect width="1080" height="1920" fill="url(#p)" mask="url(#k)"/>`;
      break;
    }
    case 'stripes': {
      body = `<defs><pattern id="s" width="72" height="72" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><rect width="22" height="72" fill="${ink}" opacity="${c.dark ? 0.06 : 0.05}"/></pattern></defs>
<rect width="1080" height="1920" fill="url(#s)"/>`;
      break;
    }
    case 'rings': {
      body = Array.from({ length: 12 }, (_, i) => {
        const r = 230 + i * 120;
        return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ink}" stroke-width="2" opacity="${(0.16 - i * 0.011).toFixed(3)}"/>`;
      }).join('');
      break;
    }
    case 'doodles': {
      const set: IconName[] = c.icon ? [c.icon, ...(RELATED[c.icon] ?? ['sparkle', 'star', 'heart'])] : ['sparkle', 'star', 'heart'];
      const cells: string[] = [];
      let k = 0;
      for (let row = 0; row < 12; row++) {
        for (let col = 0; col < 6; col++) {
          const x = col * 190 + (row % 2 ? 95 : 0) + 20;
          const y = row * 170 + 30;
          if (y > 560 && y < 1300 && x > 180 && x < 820) continue; // keep the centre clean
          const rot = ((k * 47) % 60) - 30;
          cells.push(`<use href="#i${k % set.length}" transform="translate(${x} ${y}) rotate(${rot} 32 32) scale(2.6)"/>`);
          k++;
        }
      }
      // Each glyph is defined once and reused, keeping the data URI small.
      const defs = set.map((icon, i) => `<symbol id="i${i}" viewBox="0 0 24 24" width="24" height="24" overflow="visible">${glyphMarkup(icon)}</symbol>`).join('');
      body = `<defs>${defs}</defs><g ${stroke(ink, 1.6)} opacity="${c.dark ? 0.1 : 0.09}">${cells.join('')}</g>`;
      break;
    }
  }
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" preserveAspectRatio="xMidYMid slice">${body}</svg>`);
}
