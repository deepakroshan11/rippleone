import { NextResponse, userAgent, type NextRequest } from 'next/server';
import { statsBackend } from '@/lib/stats/redis';
import { recordStat, statsTimeZone, type StatRecord } from '@/lib/stats/store';
import { StatPayloadSchema } from '@/lib/stats/shared';

/**
 * Receives anonymous usage events from the browser (see lib/stats/client.ts).
 * Always answers 204 so a blocked or dropped event never shows an error to visitors.
 * Adds the rough place (country and city headers from the host) and device type; the IP address is not stored.
 */

// Known bots are caught by userAgent().isBot; this adds test browsers and crawlers it misses.
// "bot" only counts before / ; or ) so phone models that contain the letters are not dropped.
const AUTOMATION = /headless|lighthouse|pagespeed|puppeteer|playwright|phantomjs|selenium|crawl|spider|preview|bot[/;)]/i;
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 200; // events per address per 10 minutes, per server instance
const hits = new Map<string, number[]>();
const done = () => new NextResponse(null, { status: 204 });

function overLimit(req: NextRequest): boolean {
  const ip = (req.headers.get('x-forwarded-for')?.split(',')[0] || req.headers.get('x-real-ip') || 'local').trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter(t => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > WINDOW_MS) hits.delete(k);
  return recent.length > LIMIT;
}

function header(req: NextRequest, name: string, max = 40): string | undefined {
  const raw = req.headers.get(name);
  if (!raw) return undefined;
  let value = raw;
  try { value = decodeURIComponent(raw); } catch { /* keep raw */ }
  return value.replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, max) || undefined;
}

export async function POST(req: NextRequest) {
  const backend = statsBackend();
  if (!backend) return done();
  // Only this site's own pages may send events.
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return done();
  const origin = req.headers.get('origin');
  if (origin) {
    try { if (new URL(origin).host !== req.headers.get('host')) return done(); } catch { return done(); }
  }
  const ua = userAgent(req);
  if (ua.isBot || AUTOMATION.test(req.headers.get('user-agent') || '')) return done();
  if (overLimit(req)) return done();

  const text = await req.text();
  if (text.length > 2000) return done();
  let payload;
  try { payload = StatPayloadSchema.safeParse(JSON.parse(text)); } catch { return done(); }
  if (!payload.success) return done();

  const type = ua.device.type;
  const rec: StatRecord = {
    ...payload.data,
    t: Date.now(),
    c: header(req, 'x-vercel-ip-country', 2)?.toUpperCase(),
    ci: header(req, 'x-vercel-ip-city'),
    dv: type === 'mobile' ? 'phone' : type === 'tablet' ? 'tablet' : 'desktop',
    br: ua.browser.name?.slice(0, 24),
    os: ua.os.name?.slice(0, 24),
  };
  try {
    await recordStat(backend, rec, statsTimeZone());
  } catch (e) {
    console.error('stats: could not record event', (e as Error).message);
  }
  return done();
}
