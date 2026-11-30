import { describe, expect, it } from 'vitest';
import { dayKey, routeOf, sourceOf, StatPayloadSchema } from '@/lib/stats/shared';
import { memoryBackend } from '@/lib/stats/redis';
import { readInsights, recordCommands, recordStat, type StatRecord } from '@/lib/stats/store';
import { clearFailedLogins, loginBlocked, noteFailedLogin, sameSecret, sessionToken, sessionValid } from '@/lib/stats/auth';

const HOST = 'rippleone.vercel.app';

describe('where a visit came from', () => {
  it('names well-known sources, including the LinkedIn app', () => {
    expect(sourceOf('https://www.linkedin.com/feed/', null, HOST)).toBe('LinkedIn');
    expect(sourceOf('android-app://com.linkedin.android/', null, HOST)).toBe('LinkedIn');
    expect(sourceOf('https://lnkd.in/abc123', null, HOST)).toBe('LinkedIn');
    expect(sourceOf('https://www.google.co.in/', null, HOST)).toBe('Google');
    expect(sourceOf('https://t.co/xyz', null, HOST)).toBe('X');
  });

  it('prefers a utm_source tag, and treats no referrer or our own site as direct', () => {
    expect(sourceOf('', 'linkedin', HOST)).toBe('LinkedIn');
    expect(sourceOf('', 'newsletter', HOST)).toBe('newsletter');
    expect(sourceOf('', null, HOST)).toBe('Direct');
    expect(sourceOf(`https://${HOST}/templates`, null, HOST)).toBe('Direct');
    expect(sourceOf('not a url', null, HOST)).toBe('Direct');
  });

  it('keeps unknown sites as their host name only', () => {
    expect(sourceOf('https://news.ycombinator.com/item?id=1', null, HOST)).toBe('news.ycombinator.com');
  });
});

describe('what the browser may send', () => {
  const ok = { v: 'abcdefgh1234', s: 'zyxwvu9876', e: 'page', p: '/templates' };

  it('accepts a normal page view and small labels', () => {
    expect(StatPayloadSchema.safeParse(ok).success).toBe(true);
    expect(StatPayloadSchema.safeParse({ ...ok, e: 'export', d: { format: 'video' } }).success).toBe(true);
  });

  it('rejects paths with a query string, so prompts in URLs can never be stored', () => {
    expect(StatPayloadSchema.safeParse({ ...ok, p: '/editor/new?prompt=my secret app idea' }).success).toBe(false);
  });

  it('rejects long free text, unknown events and too many details', () => {
    expect(StatPayloadSchema.safeParse({ ...ok, d: { note: 'x'.repeat(80) } }).success).toBe(false);
    expect(StatPayloadSchema.safeParse({ ...ok, e: 'keystrokes' }).success).toBe(false);
    expect(StatPayloadSchema.safeParse({ ...ok, d: { a: 'x', b: 'x', c: 'x', d: 'x', e: 'x' } }).success).toBe(false);
    expect(StatPayloadSchema.safeParse({ ...ok, v: 'Robert<script>' }).success).toBe(false);
  });

  it('groups pages into routes and keeps the template slug', () => {
    expect(routeOf('/editor/template/hollyberry-float')).toEqual({ route: '/editor/template/[slug]', template: 'hollyberry-float' });
    expect(routeOf('/templates/')).toEqual({ route: '/templates' });
    expect(routeOf('/wp-admin/login.php')).toEqual({ route: '(other)' });
  });

  it('counts days in the chosen time zone', () => {
    const lateEveningUtc = Date.UTC(2026, 10, 29, 20, 0); // 01:30 on the 30th in India
    expect(dayKey(lateEveningUtc, 'UTC')).toBe('2026-11-29');
    expect(dayKey(lateEveningUtc, 'Asia/Kolkata')).toBe('2026-11-30');
  });
});

describe('private page login', () => {
  const pw = 'correct-horse-battery';

  it('accepts its own fresh session and nothing else', () => {
    const token = sessionToken(pw, 1_000);
    expect(sessionValid(token, pw, 2_000)).toBe(true);
    expect(sessionValid(token, 'another-password', 2_000)).toBe(false);
    expect(sessionValid(token.replace(/.$/, c => (c === 'A' ? 'B' : 'A')), pw, 2_000)).toBe(false);
    expect(sessionValid(`${Date.now() + 1e9}.forged`, pw)).toBe(false);
    expect(sessionValid(undefined, pw)).toBe(false);
  });

  it('expires after 30 days', () => {
    const token = sessionToken(pw, 0);
    expect(sessionValid(token, pw, 29 * 86_400_000)).toBe(true);
    expect(sessionValid(token, pw, 31 * 86_400_000)).toBe(false);
  });

  it('locks an address out for 15 minutes after 5 wrong passwords', () => {
    const ip = 'test-address';
    for (let i = 0; i < 4; i++) noteFailedLogin(ip, 1_000);
    expect(loginBlocked(ip, 1_000)).toBe(false);
    noteFailedLogin(ip, 1_000);
    expect(loginBlocked(ip, 1_000)).toBe(true);
    expect(loginBlocked('another-address', 1_000)).toBe(false);
    expect(loginBlocked(ip, 1_000 + 16 * 60_000)).toBe(false);
    clearFailedLogins(ip);
  });

  it('compares secrets of different lengths safely', () => {
    expect(sameSecret('abc', 'abc')).toBe(true);
    expect(sameSecret('abc', 'abcd')).toBe(false);
  });
});

describe('recording and reading visits', () => {
  const tz = 'Asia/Kolkata';
  const t0 = Date.UTC(2026, 10, 30, 6, 0);
  const visit = (over: Partial<StatRecord>): StatRecord => ({ v: 'visitor00001', s: 'visit00001', e: 'page', p: '/', t: t0, c: 'IN', ci: 'Chennai', dv: 'phone', br: 'Chrome', os: 'Android', ...over });

  it('only the first event of a visit updates visitor counts and sources', () => {
    const first = recordCommands(visit({ n: true, src: 'LinkedIn' }), tz).map(c => c[0]);
    const later = recordCommands(visit({}), tz).map(c => c[0]);
    expect(first).toContain('PFADD');
    expect(later).not.toContain('PFADD');
  });

  it('turns events into totals, ranked lists and a readable activity feed', async () => {
    const db = memoryBackend();
    const events: StatRecord[] = [
      visit({ n: true, src: 'LinkedIn' }),
      visit({ p: '/editor/template/hollyberry-float', t: t0 + 60_000 }),
      visit({ e: 'ai_design', p: '/editor/template/hollyberry-float', d: { layout: 'float3d' }, t: t0 + 120_000 }),
      visit({ e: 'export', p: '/editor/template/hollyberry-float', d: { format: 'video' }, t: t0 + 180_000 }),
      visit({ e: 'save', p: '/editor/template/hollyberry-float', t: t0 + 190_000 }),
      // someone else, on a desktop, from Google
      { v: 'visitor00002', s: 'visit00002', e: 'page', p: '/templates', n: true, src: 'Google', t: t0 + 200_000, c: 'GB', ci: 'London', dv: 'desktop', br: 'Edge', os: 'Windows' },
      // the first person comes back later in a new visit
      visit({ s: 'visit00003', n: true, src: 'Direct', t: t0 + 3_600_000 }),
    ];
    for (const e of events) await recordStat(db, e, tz);

    const data = await readInsights(db, 7, tz, t0 + 3_700_000);
    expect(data.totals).toMatchObject({ visitors: 2, visits: 3, pageViews: 4, aiDesigns: 1, exports: 1, saves: 1 });
    expect(data.sources.map(s => s.label).sort()).toEqual(['Direct', 'Google', 'LinkedIn']);
    expect(data.templates[0]).toEqual({ label: 'Hollyberry', count: 1 });
    expect(data.exports[0]).toEqual({ label: 'Video', count: 1 });
    expect(data.countries.map(c => c.label)).toEqual(expect.arrayContaining(['India', 'United Kingdom']));

    expect(data.feed).toHaveLength(3);
    const latest = data.feed[0];
    expect(latest.returning).toBe(true);
    const firstVisit = data.feed.find(f => f.id === 'visit00001')!;
    expect(firstVisit).toMatchObject({ place: 'Chennai, India', device: 'phone', system: 'Android · Chrome', source: 'LinkedIn' });
    expect(firstVisit.steps.map(s => s.label)).toEqual(['Home', 'Opened Hollyberry', 'Made an AI design', 'Exported Video', 'Saved']);
  });

  it('shows hourly visits for a single day', async () => {
    const db = memoryBackend();
    await recordStat(db, visit({ n: true }), tz);
    const data = await readInsights(db, 1, tz, t0 + 1000);
    expect(data.series).toHaveLength(24);
    expect(data.series.reduce((sum, h) => sum + h.visits, 0)).toBe(1);
  });
});
