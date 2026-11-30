import { z } from 'zod';

/**
 * Anonymous usage statistics for the private insights page.
 * Shared by the browser tracker and the server. Only counts *what* happens (which page, which feature,
 * which export format), never the content people type or make.
 */

export const STAT_EVENTS = ['page', 'ai_design', 'ai_edit', 'ai_error', 'save', 'export', 'import', 'github'] as const;
export type StatEvent = (typeof STAT_EVENTS)[number];

const id = z.string().regex(/^[a-z0-9]{8,24}$/);
/** Short labels only: template slugs, layouts, export formats, sources. */
const label = z.string().trim().min(1).max(40).regex(/^[\w .:/-]+$/);

export const StatPayloadSchema = z.object({
  /** Random visitor id kept in the browser (not a cookie). */
  v: id,
  /** Random id for this visit (one per browser tab session). */
  s: id,
  e: z.enum(STAT_EVENTS),
  /** Page path without the query string, so prompts in URLs are never sent. */
  p: z.string().max(120).regex(/^\/[\w\-/.]*$/),
  /** First event of the visit: carries the source and starts the visit counters. */
  n: z.boolean().optional(),
  src: label.optional(),
  d: z.record(z.string().regex(/^[a-z]{1,12}$/), z.union([label, z.number().finite()]))
    .refine(d => Object.keys(d).length <= 4, 'too many details')
    .optional(),
});
export type StatPayload = z.infer<typeof StatPayloadSchema>;

/** Where a visit came from, from the referrer (or a utm_source tag in the link). */
export function sourceOf(referrer: string, utmSource: string | null, selfHost: string): string {
  const utm = utmSource?.trim().toLowerCase().replace(/[^\w .-]/g, '').slice(0, 30);
  if (utm) return KNOWN.find(([, key]) => key === utm)?.[2] ?? utm;
  if (!referrer) return 'Direct';
  let host = '';
  try { host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, ''); } catch { return 'Direct'; }
  if (!host || host === selfHost || host === 'localhost') return 'Direct';
  for (const [test, , name] of KNOWN) if (test.test(host)) return name;
  return host.replace(/[^\w.-]/g, '').slice(0, 40) || 'Direct';
}

/** Hostname pattern → friendly source name (app referrers such as android-app://com.linkedin.android included). */
const KNOWN: Array<[RegExp, string, string]> = [
  [/linkedin|^lnkd\.in$/, 'linkedin', 'LinkedIn'],
  [/(^|\.)google\.|googleapis|android\.gm/, 'google', 'Google'],
  [/(^|\.)bing\.com$/, 'bing', 'Bing'],
  [/duckduckgo/, 'duckduckgo', 'DuckDuckGo'],
  [/(^|\.)github\.(com|io)$/, 'github', 'GitHub'],
  [/(^|\.)(x|twitter)\.com$|^t\.co$/, 'x', 'X'],
  [/facebook|^fb\.(me|com)$/, 'facebook', 'Facebook'],
  [/instagram/, 'instagram', 'Instagram'],
  [/whatsapp|^wa\.me$/, 'whatsapp', 'WhatsApp'],
  [/youtube|^youtu\.be$/, 'youtube', 'YouTube'],
  [/reddit/, 'reddit', 'Reddit'],
  [/chatgpt|openai/, 'chatgpt', 'ChatGPT'],
  [/(^|\.)claude\.ai$/, 'claude', 'Claude'],
  [/(^|\.)vercel\.(com|app)$/, 'vercel', 'Vercel'],
];

/** Page path → route label used for counting (templates keep their slug separately). */
export function routeOf(path: string): { route: string; template?: string } {
  const m = path.match(/^\/(templates|editor\/template)\/([a-z0-9-]{1,60})\/?$/);
  if (m) return { route: m[1] === 'templates' ? '/templates/[slug]' : '/editor/template/[slug]', template: m[2] };
  const p = path.replace(/\/+$/, '') || '/';
  return { route: ROUTES[p] ? p : '(other)' };
}

export const ROUTES: Record<string, string> = {
  '/': 'Home',
  '/templates': 'Templates',
  '/templates/[slug]': 'Template details',
  '/editor/new': 'Editor',
  '/editor/template/[slug]': 'Editor (template)',
  '/dashboard': 'Projects',
  '/privacy': 'Privacy',
  '/terms': 'Terms',
  '(other)': 'Missing page',
};

export const EXPORT_LABELS: Record<string, string> = {
  video: 'Video', png: 'PNG image', bundle: 'Code bundle', lottie: 'Lottie', flutter: 'Flutter',
  native: 'Android & iOS', json: 'Project file', html: 'HTML', react: 'React',
};

/** Calendar day (YYYY-MM-DD) in the given IANA time zone. */
export function dayKey(ms: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

/** Hour of day (0-23) in the given time zone. */
export function hourOf(ms: number, timeZone: string): number {
  try {
    return Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(ms));
  } catch {
    return new Date(ms).getUTCHours();
  }
}
