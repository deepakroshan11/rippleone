import { LAYOUTS } from '@/lib/ai/splash-spec';
import { LIBRARY_BY_SLUG } from '@/lib/templates/splash-library';
import type { Cmd, StatsBackend } from './redis';
import { dayKey, EXPORT_LABELS, hourOf, routeOf, ROUTES, type StatPayload } from './shared';

/** One stored event: what the browser sent plus what the server adds (time, rough place, device). */
export interface StatRecord extends StatPayload {
  t: number;
  /** Country code and city from the host's network headers. The IP address itself is never stored. */
  c?: string;
  ci?: string;
  dv?: 'phone' | 'tablet' | 'desktop';
  br?: string;
  os?: string;
}

const LOG = 'ro:log';
const LOG_MAX = 4000;
const KEEP_SECONDS = 100 * 24 * 3600;
const dayHash = (day: string) => `ro:d:${day}`;
const visitorsKey = (day: string) => `ro:v:${day}`;
const visitsKey = (day: string) => `ro:s:${day}`;

/** Days are counted in STATS_TIMEZONE (an IANA name such as Asia/Kolkata), UTC by default. */
export function statsTimeZone(): string {
  const tz = process.env.STATS_TIMEZONE?.trim() || 'UTC';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

/** Redis commands that store one event: the activity log plus daily counters. */
export function recordCommands(rec: StatRecord, tz: string): Cmd[] {
  const day = dayKey(rec.t, tz);
  const h = dayHash(day);
  const cmds: Cmd[] = [['LPUSH', LOG, JSON.stringify(rec)], ['HINCRBY', h, `e:${rec.e}`, 1]];
  if (rec.e === 'page') {
    const { route, template } = routeOf(rec.p);
    cmds.push(['HINCRBY', h, `p:${route}`, 1]);
    if (template && LIBRARY_BY_SLUG[template]) cmds.push(['HINCRBY', h, `t:${template}`, 1]);
  }
  const format = rec.d?.format;
  if (rec.e === 'export' && typeof format === 'string' && EXPORT_LABELS[format]) cmds.push(['HINCRBY', h, `x:${format}`, 1]);
  const layout = rec.d?.layout;
  if (rec.e === 'ai_design' && typeof layout === 'string' && (LAYOUTS as readonly string[]).includes(layout)) {
    cmds.push(['HINCRBY', h, `l:${layout}`, 1]);
  }
  if (rec.n) {
    cmds.push(
      ['PFADD', visitorsKey(day), rec.v],
      ['PFADD', visitsKey(day), rec.s],
      ['HINCRBY', h, `c:${rec.c || '??'}`, 1],
      ['HINCRBY', h, `s:${rec.src || 'Direct'}`, 1],
      ['HINCRBY', h, `dv:${rec.dv || 'desktop'}`, 1],
      ['EXPIRE', h, KEEP_SECONDS],
      ['EXPIRE', visitorsKey(day), KEEP_SECONDS],
      ['EXPIRE', visitsKey(day), KEEP_SECONDS],
      ['LTRIM', LOG, 0, LOG_MAX - 1],
    );
  }
  return cmds;
}

export async function recordStat(backend: StatsBackend, rec: StatRecord, tz: string): Promise<void> {
  await backend.run(recordCommands(rec, tz));
}

// ---------- reading ----------

export type Ranked = Array<{ label: string; count: number }>;
export interface FeedVisit {
  id: string;
  visitor: string;
  returning: boolean;
  place: string;
  device: 'phone' | 'tablet' | 'desktop';
  system: string;
  source?: string;
  start: number;
  end: number;
  steps: Array<{ label: string; kind: 'page' | 'action' | 'error' }>;
}
export interface Insights {
  days: number;
  timeZone: string;
  generatedAt: number;
  totals: { visitors: number; visits: number; pageViews: number; aiDesigns: number; aiEdits: number; aiErrors: number; exports: number; saves: number; imports: number };
  /** Daily (or hourly for one day) visits for the chart. */
  series: Array<{ label: string; visits: number }>;
  pages: Ranked;
  templates: Ranked;
  sources: Ranked;
  countries: Ranked;
  devices: Ranked;
  exports: Ranked;
  layouts: Ranked;
  feed: FeedVisit[];
}

const regionNames = (() => {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; }
})();
export function countryName(code?: string): string {
  if (!code || code === '??') return 'Unknown';
  try { return regionNames?.of(code) ?? code; } catch { return code; }
}

function pairs(raw: unknown): Array<[string, number]> {
  if (Array.isArray(raw)) {
    const out: Array<[string, number]> = [];
    for (let i = 0; i + 1 < raw.length; i += 2) out.push([String(raw[i]), Number(raw[i + 1]) || 0]);
    return out;
  }
  if (raw && typeof raw === 'object') return Object.entries(raw).map(([k, v]) => [k, Number(v) || 0]);
  return [];
}

function parseRecord(raw: unknown): StatRecord | null {
  try {
    const r = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return r && typeof r.t === 'number' && typeof r.s === 'string' && typeof r.v === 'string' && typeof r.e === 'string' ? (r as StatRecord) : null;
  } catch {
    return null;
  }
}

export function stepOf(r: StatRecord): FeedVisit['steps'][number] {
  switch (r.e) {
    case 'page': {
      const { route, template } = routeOf(r.p);
      const name = template ? LIBRARY_BY_SLUG[template]?.name : undefined;
      if (route === '/templates/[slug]') return { label: name ? `Viewed ${name}` : 'Viewed a template', kind: 'page' };
      if (route === '/editor/template/[slug]') return { label: name ? `Opened ${name}` : 'Opened a template', kind: 'page' };
      return { label: ROUTES[route] ?? 'Page', kind: 'page' };
    }
    case 'ai_design': return { label: 'Made an AI design', kind: 'action' };
    case 'ai_edit': return { label: 'AI edit', kind: 'action' };
    case 'ai_error': return { label: 'AI request failed', kind: 'error' };
    case 'save': return { label: 'Saved', kind: 'action' };
    case 'export': return { label: `Exported ${EXPORT_LABELS[String(r.d?.format)] ?? 'a file'}`, kind: 'action' };
    case 'import': return { label: `Imported ${String(r.d?.kind ?? 'a design')}`, kind: 'action' };
    case 'github': return { label: 'Connected GitHub', kind: 'action' };
    default: return { label: 'Action', kind: 'action' };
  }
}

export async function readInsights(backend: StatsBackend, days: number, tz: string, now = Date.now()): Promise<Insights> {
  const dayList = [...new Set(Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * 86_400_000, tz)))];
  const n = dayList.length;
  const out = await backend.run([
    ...dayList.map((d): Cmd => ['HGETALL', dayHash(d)]),
    ...dayList.map((d): Cmd => ['PFCOUNT', visitsKey(d)]),
    ['PFCOUNT', ...dayList.map(visitorsKey)],
    ['PFCOUNT', ...dayList.map(visitsKey)],
    ['LRANGE', LOG, 0, 799],
  ]);

  const sum = new Map<string, number>();
  for (let i = 0; i < n; i++) for (const [field, value] of pairs(out[i])) sum.set(field, (sum.get(field) ?? 0) + value);
  const get = (field: string) => sum.get(field) ?? 0;
  const group = (prefix: string, label: (key: string) => string, limit = 8): Ranked =>
    [...sum].filter(([k]) => k.startsWith(prefix))
      .map(([k, count]) => ({ label: label(k.slice(prefix.length)), count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);

  const inRange = new Set(dayList);
  // Results are in command order: n day hashes, n daily visit counts, 2 range totals, then the log.
  const log = ((out[2 * n + 2] as unknown[] | null) ?? []).map(parseRecord).filter((r): r is StatRecord => !!r);
  const recent = log.filter(r => inRange.has(dayKey(r.t, tz)));

  // Chart: hourly visits for a single day, otherwise visits per day.
  const today = dayList[n - 1];
  const series = days === 1
    ? Array.from({ length: 24 }, (_, h) => ({
        label: `${String(h).padStart(2, '0')}:00`,
        visits: new Set(recent.filter(r => dayKey(r.t, tz) === today && hourOf(r.t, tz) === h).map(r => r.s)).size,
      }))
    : dayList.map((d, i) => ({ label: d, visits: Number(out[n + i]) || 0 }));

  // Activity feed: one row per visit, newest first.
  const sessionsByVisitor = new Map<string, Set<string>>();
  for (const r of log) (sessionsByVisitor.get(r.v) ?? sessionsByVisitor.set(r.v, new Set()).get(r.v)!).add(r.s);
  const bySession = new Map<string, StatRecord[]>();
  for (const r of recent) (bySession.get(r.s) ?? bySession.set(r.s, []).get(r.s)!).push(r);
  const feed: FeedVisit[] = [...bySession.values()].slice(0, 60).map(records => {
    const rs = [...records].sort((a, b) => a.t - b.t);
    const first = rs[0];
    const placed = rs.find(r => r.c || r.ci) ?? first;
    const steps: FeedVisit['steps'] = [];
    for (const r of rs) {
      const step = stepOf(r);
      if (steps[steps.length - 1]?.label !== step.label) steps.push(step);
    }
    return {
      id: first.s,
      visitor: `#${first.v.slice(0, 4)}`,
      returning: (sessionsByVisitor.get(first.v)?.size ?? 0) > 1,
      place: placed.ci ? `${placed.ci}, ${countryName(placed.c)}` : placed.c ? countryName(placed.c) : 'Place unknown',
      device: first.dv ?? 'desktop',
      system: [first.os, first.br].filter(Boolean).join(' · ') || 'Unknown browser',
      source: rs.find(r => r.n)?.src,
      start: first.t,
      end: rs[rs.length - 1].t,
      steps: steps.slice(0, 14),
    };
  });

  const deviceLabel: Record<string, string> = { phone: 'Phone', tablet: 'Tablet', desktop: 'Desktop' };
  return {
    days,
    timeZone: tz,
    generatedAt: now,
    totals: {
      visitors: Number(out[2 * n]) || 0,
      visits: Number(out[2 * n + 1]) || 0,
      pageViews: get('e:page'),
      aiDesigns: get('e:ai_design'),
      aiEdits: get('e:ai_edit'),
      aiErrors: get('e:ai_error'),
      exports: get('e:export'),
      saves: get('e:save'),
      imports: get('e:import'),
    },
    series,
    pages: group('p:', k => ROUTES[k] ?? k),
    templates: group('t:', k => LIBRARY_BY_SLUG[k]?.name ?? k),
    sources: group('s:', k => k),
    countries: group('c:', k => countryName(k)),
    devices: group('dv:', k => deviceLabel[k] ?? k),
    exports: group('x:', k => EXPORT_LABELS[k] ?? k),
    layouts: group('l:', k => k),
    feed,
  };
}
