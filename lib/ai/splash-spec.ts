import { z } from 'zod';
import { ICON_NAMES, type IconName } from '@/lib/graphics/icon-data';
import { PATTERNS } from '@/lib/graphics/splash-art';
import { OBJECTS_3D } from '@/lib/graphics/art3d';

/**
 * The SplashSpec is the ONLY thing the AI designs.
 * It is a high-level "art direction" — no pixel coordinates.
 * `buildProjectFromSpec` turns it into a full, well-laid-out Project.
 */

const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = (fallback: string) =>
  z.string().transform(s => s.trim()).pipe(z.string().regex(HEX)).catch(fallback);

export const LAYOUTS = [
  'emblem', 'wordmark', 'neon', 'editorial', 'orbit',
  'pulse', 'pop', 'card', 'bars', 'frame', 'echo', 'grid', 'confetti', 'horizon',
  'chat', 'tiles', 'route', 'chart', 'scan', 'fan',
  'float3d', 'coin', 'planet', 'cubes', 'glass', 'icon3d', 'tunnel', 'orbit3d',
  'wordbox', 'blobs', 'arch', 'blocks', 'ribbon',
  'monoline', 'spectrum', 'mascot', 'pinwheel', 'swoosh', 'emboss', 'rgbsplit',
  'recdisc', 'pixel', 'flipboard', 'neonsign', 'heartbeat', 'aperture', 'liquid', 'terminal', 'warp', 'radar',
  'helix', 'stickies', 'filmstrip', 'clock', 'brush', 'balloons', 'keycaps', 'polyglot',
  'dotline', 'corner',
] as const;
/** Whole-scene camera move: zoom in / zoom out reveals, slow push or pull. */
export const CAMERAS = ['none', 'zoomIn', 'zoomOut', 'push', 'pull'] as const;
/** Opening scene: a brand-colour intro screen that reveals the splash. */
export const TRANSITIONS = ['none', 'iris', 'zoom', 'curtain', 'sweep', 'shutter', 'blinds', 'diagonal', 'bubbles', 'split', 'tiles', 'drop'] as const;
export const EMBLEMS = ['monogram', 'ring', 'orb', 'none'] as const;
export const TYPOGRAPHY = ['geometric', 'clean', 'serif', 'mono', 'display', 'grotesk', 'elegant', 'rounded', 'condensed'] as const;
/** Title entrance options (overrides the motion preset's default). */
export const TITLE_MOTIONS = ['rise', 'blurIn', 'wipe', 'stamp', 'pop', 'typewriter', 'flip', 'zoomDepth', 'fade'] as const;
/** Colour transition that covers the screen at the very end (hand-off into the app). */
export const OUTROS = ['none', 'wipe', 'rise', 'circle', 'fade', 'blinds'] as const;
export const MOTIONS = ['calm', 'snappy', 'dramatic', 'glitch'] as const;
export const LOADERS = ['dots', 'bar', 'none'] as const;
export const BACKGROUNDS = ['solid', 'gradient', 'radial'] as const;

export const SplashSpecSchema = z.object({
  appName: z.string().trim().min(1).max(24),
  tagline: z.string().trim().max(48).optional().catch(undefined),
  layout: z.enum(LAYOUTS).catch('emblem'),
  emblem: z.enum(EMBLEMS).catch('monogram'),
  monogram: z.string().trim().max(2).optional().catch(undefined),
  /** App-icon glyph (replaces the letter monogram when set). */
  icon: z.enum(ICON_NAMES as [IconName, ...IconName[]]).optional().catch(undefined),
  /** Supporting object icons (tiles, photo cards, route vehicle). */
  objects: z.array(z.enum(ICON_NAMES as [IconName, ...IconName[]])).max(8).optional().catch(undefined),
  /** 3D objects used by the float3d layout (and accents elsewhere). */
  objects3d: z.array(z.enum(OBJECTS_3D)).max(6).optional().catch(undefined),
  /** Camera zoom across the whole splash. */
  camera: z.enum(CAMERAS).catch('none'),
  /** Title entrance (optional — defaults to the motion preset). */
  titleMotion: z.enum(TITLE_MOTIONS).optional().catch(undefined),
  /** Closing colour transition. */
  outro: z.enum(OUTROS).catch('none'),
  /** Show the brand mark on the opening transition screen (false = pure colour wipe). */
  introMark: z.boolean().catch(true),
  /** Opening scene transition. */
  transition: z.enum(TRANSITIONS).catch('none'),
  /** Full-screen background artwork. */
  pattern: z.enum(PATTERNS).catch('none'),
  /** Small credit line at the bottom, e.g. "from Ripple Labs". */
  footer: z.string().trim().max(32).optional().catch(undefined),
  typography: z.enum(TYPOGRAPHY).catch('geometric'),
  motion: z.enum(MOTIONS).catch('calm'),
  loader: z.enum(LOADERS).catch('dots'),
  backgroundStyle: z.enum(BACKGROUNDS).catch('solid'),
  palette: z.object({
    background: hex('#0B1020'),
    backgroundEnd: hex('#141B33'),
    primary: hex('#6366F1'),
    accent: hex('#22D3EE'),
    text: hex('#F8FAFC'),
  }),
  particles: z.boolean().catch(false),
  durationMs: z.number().min(2000).max(4500).catch(3000),
  rationale: z.string().max(400).optional().catch(undefined),
});

export type SplashSpec = z.infer<typeof SplashSpecSchema>;

/** Human-readable schema shown to the model (kept short on purpose). */
export const SPEC_SCHEMA_TEXT = `{
  "appName": string (max 24 chars, the brand as it should appear),
  "tagline": string (optional, max 48 chars, short and punchy),
  "layout": ${LAYOUTS.map(l => `"${l}"`).join(' | ')},
  "emblem": "monogram" | "ring" | "orb" | "none",
  "monogram": string (1-2 letters, only if emblem is "monogram"),
  "icon": optional app-icon glyph, one of: ${ICON_NAMES.join(', ')},
  "pattern": ${PATTERNS.map(p => `"${p}"`).join(' | ')} (background artwork),
  "transition": ${TRANSITIONS.map(p => `"${p}"`).join(' | ')} (opening scene),
  "camera": ${CAMERAS.map(p => `"${p}"`).join(' | ')} (whole-scene zoom),
  "titleMotion": optional ${TITLE_MOTIONS.map(p => `"${p}"`).join(' | ')},
  "outro": ${OUTROS.map(p => `"${p}"`).join(' | ')} (closing colour transition),
  "introMark": boolean (false = opening transition is a pure colour wipe),
  "objects": optional array of up to 8 icon names used by tiles / fan / route layouts,
  "objects3d": optional array of up to 6 of ${OBJECTS_3D.map(o => `"${o}"`).join(', ')} for the float3d layout,
  "footer": string (optional, e.g. "from Ripple Labs"; only if a parent company is named),
  "typography": ${TYPOGRAPHY.map(p => `"${p}"`).join(' | ')},
  "motion": "calm" | "snappy" | "dramatic" | "glitch",
  "loader": "dots" | "bar" | "none",
  "backgroundStyle": "solid" | "gradient" | "radial",
  "palette": { "background": "#RRGGBB", "backgroundEnd": "#RRGGBB", "primary": "#RRGGBB", "accent": "#RRGGBB", "text": "#RRGGBB" },
  "particles": boolean,
  "durationMs": number (2000-4500),
  "rationale": string (one sentence: why these choices fit the brand)
}`;

/** What each layout looks like — shared by the pick and refine prompts. */
export const LAYOUT_GUIDE = `- emblem: centred badge/icon above the name. Safe default.
- wordmark: big name only + thin accent divider. Confident brands, media.
- neon: dark, glowing, particles. Gaming, AI, nightlife.
- editorial: serif capitals, refined. Luxury, fashion, publishing.
- orbit: ring with orbiting dot. Travel, space, connectivity.
- pulse: concentric radar rings around a dot. Delivery, maps, rides, payments, live.
- pop: oversized name bursting in on a bold brand colour. Ticketing, food, sales, kids.
- card: a card/ticket panel holding the name (emblem: monogram=chip, ring=ticket notches). Banking, tickets, passes.
- bars: equaliser bars. Music, voice, podcasts, fitness.
- frame: thin double border around the screen. Hotels, fine dining, fashion houses.
- echo: the name repeated above/below in fading copies. Social video, streetwear, events.
- grid: blueprint grid lines behind an emblem. Developer tools, data, accounting.
- confetti: scattered coloured shapes around an emblem. Celebrations, dating, kids, games.
- horizon: large rising sun at the bottom. Travel, wellness, mornings, festivals.
- chat: message bubbles pop in with a typing indicator. Messaging, support bots, communities.
- tiles: 3x3 grid of service tiles around the app icon. Super-apps, utilities, kids learning.
- route: map card with a dotted route, vehicle and a dropping pin. Delivery, rides, logistics.
- chart: rising bar chart with a gain chip. Trading, crypto, budgeting, analytics.
- scan: scanner brackets over a QR code with a moving scan line. Payments, check-in, scanning.
- fan: three fanned photo cards. Photos, wallpapers, cards, collections.
- float3d: extruded 3D app icon with glossy spheres, cubes and rings floating at different depths. Any modern brand.
- coin: big spinning 3D coin with small coins and sparkles. Payments, rewards, crypto, savings.
- planet: ringed planet with orbiting moons. Space, education, travel, science, games.
- cubes: isometric blocks drop in and stack. Developer tools, storage, building, kids, games.
- glass: layered frosted-glass cards over soft colour. Premium fintech, SaaS, wellness.
- icon3d: one giant extruded app icon tilting in 3D. Any brand that wants the logo front and centre.
- tunnel: twisted depth tunnel of frames zooming toward an icon. Gaming, media, VPN, speed.
- orbit3d: spheres orbiting a core on a tilted 3D ellipse. AI, science, networks, platforms.
- wordbox: bold name where the last word is stamped into a ticket box. Ticketing, events, going-out, food, deals.
- blobs: two overlapping organic colour blobs behind a big 1-2 letter mark. Telecom, fintech, youth brands.
- arch: nested gateway arches with a glossy sun, lowercase name below. City guides, going-out, lifestyle, travel.
- blocks: bold diagonal colour bands sweep in with the name on top. Sports, sales, festivals, media.
- ribbon: big name with the tagline on a sweeping banner ribbon. Telecom, airlines, insurance, campaigns.
- monoline: the first letter drawn as overlapping gradient ribbons on a clean background. Fashion, beauty, lifestyle, retail.
- spectrum: glowing vertical light lines stretch in behind a bold name. Streaming, film, media, nightlife.
- mascot: a cute bouncing blob character with a speech bubble. Learning, kids, games, friendly consumer apps.
- pinwheel: four colourful capsules fly in and lock into a pinwheel mark. Workplace, collaboration, productivity, platforms.
- swoosh: lowercase name with a smile swoosh drawn underneath. Shopping, marketplaces, delivery, everyday apps.
- emboss: metallic embossed shield badge on charcoal with a light sweep. Premium cards, members' clubs, wealth.
- rgbsplit: mark and name with a cyan/red glitch split. Short video, creators, music, youth.
- recdisc: spinning recording disc with REC light, live voice waveform and a typed status line. Voice AI, podcasts, audio tools.
- pixel: the first letter assembles pixel by pixel. Retro games, indie studios, pixel art.
- flipboard: airport split-flap tiles flip into the name. Travel, flights, transit, events.
- neonsign: flickering neon-tube name in a neon frame on a brick wall. Bars, nightlife, diners, music venues.
- heartbeat: an ECG line draws across and a heart beats. Health, fitness, clinics, insurance.
- aperture: camera iris blades spin in around a glass lens. Camera, photo, video, creators.
- liquid: a liquid wave rises to fill the screen with bubbles. Drinks, water, cleaning, fuel, finance (cash flow).
- terminal: a code window types commands with a blinking cursor. Developer tools, CLIs, hosting, AI agents.
- warp: hyperspace streaks rush outward around the icon. Speed, VPN, space, gaming, delivery.
- radar: a radar beam sweeps with blips. Security, tracking, location, monitoring.
- helix: a DNA double helix twists in 3D. Biotech, genetics, health, science.
- stickies: sticky notes slap onto the screen. Notes, to-dos, planning, classrooms.
- filmstrip: a film strip slides through with frames. Video editing, cinema, reels.
- clock: hands spin around a clock face. Time tracking, reminders, alarms, calendars.
- brush: a painted brush stroke sweeps behind the name. Art, design, creative tools, cosmetics.
- balloons: balloons float up. Parties, gifting, birthdays, celebrations.
- keycaps: keyboard keys spell out the name, the tagline sits on the spacebar. Writing, typing, coding, productivity.
- polyglot: a glowing voice orb with greetings in many languages fading around it. Translation, language, voice, global apps.
- dotline: ultra-minimal — a dot, a hairline drawing out and the name rising above it. Any calm, premium or modern brand.
- corner: Swiss minimal — small mark top-left, the name set large bottom-left. Studios, agencies, fashion, editorial.

Patterns (background art): rays = rotating sunburst (bold/celebratory), blobs = soft gradient mesh (modern/friendly),
aurora = glowing light at the top (premium/night), waves = layered waves (calm/travel), dots = dot field at the edges (clean/tech),
stripes = diagonal stripes (sporty/energetic), rings = concentric rings (audio/signal), doodles = themed icon wallpaper (food/chat/kids), none = plain.

Camera: zoomIn = starts wide and ends punching into the logo, zoomOut = starts close on the logo and pulls back,
push = slow push in then punch, pull = slow pull back. none = static.

Transitions (opening scene before the splash): blinds = vertical slats slide away, diagonal = screen splits along a diagonal,
bubbles = circles pop away from the centre, split = top and bottom halves part, tiles = mosaic squares shrink away, drop = brand screen falls,
iris = brand screen closes into the logo, zoom = logo flies toward the viewer,
curtain = brand screen splits open, sweep = brand screen lifts up, shutter = horizontal bands slide away, none = no intro.`;
