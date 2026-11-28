import { NextResponse, type NextRequest } from 'next/server';

/**
 * Small per-visitor limit on AI requests, to protect the shared Gemini key.
 * In-memory: on serverless hosts each instance counts separately, so this is a soft guard, not a hard quota.
 */
const WINDOW_MS = 60 * 60 * 1000;
const LIMIT = Number(process.env.AI_RATE_LIMIT_PER_HOUR) || 20;
const hits = new Map<string, number[]>();

function clientId(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0] : req.headers.get('x-real-ip')) || 'local';
}

/** Returns a 429 response when the visitor is over the limit, otherwise records the hit and returns null. */
export function rateLimit(req: NextRequest): NextResponse | null {
  const id = clientId(req);
  const now = Date.now();
  const recent = (hits.get(id) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    const retryMin = Math.ceil((WINDOW_MS - (now - recent[0])) / 60000);
    return NextResponse.json(
      { error: `You've reached the limit of ${LIMIT} AI requests per hour. Please try again in ${retryMin} min.` },
      { status: 429, headers: { 'Retry-After': String(retryMin * 60) } },
    );
  }
  recent.push(now);
  hits.set(id, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > WINDOW_MS) hits.delete(k);
  return null;
}
