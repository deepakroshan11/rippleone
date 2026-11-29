import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { GitHubError, listRepos, normaliseRepo, summariseRepo } from '@/lib/github/repo';

/**
 * Connect a GitHub repo. With only a token: list the user's repos. With a repo: read a few
 * files and return a summary (name, framework, colours, icon, facts). The token is used for
 * this request only; it is never stored or logged on the server.
 */
const Body = z.object({ token: z.string().min(10).max(300), repo: z.string().max(300).optional() });

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Paste a GitHub access token first.' }, { status: 400 });
  const token = parsed.data.token.trim();
  try {
    if (!parsed.data.repo) return NextResponse.json({ repos: await listRepos(token) });
    const full = normaliseRepo(parsed.data.repo);
    if (!full) return NextResponse.json({ error: 'Use a repo like owner/name or its GitHub link.' }, { status: 400 });
    return NextResponse.json({ summary: await summariseRepo(full, token) });
  } catch (e) {
    if (e instanceof GitHubError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: 'Could not reach GitHub. Try again.' }, { status: 502 });
  }
}
