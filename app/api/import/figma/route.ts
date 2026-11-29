import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseFigmaUrl, pickFrame, planFromFigma, type FigmaNode } from '@/lib/import/figma';

/**
 * Import a Figma frame as RippleOne layers. The user's personal access token is used for
 * this request only: it is never stored or logged. Rendered pieces come back as links to
 * our image proxy (/api/import/figma/image), which the browser inlines into the project.
 */
const Body = z.object({ url: z.string().min(10).max(2000), token: z.string().min(10).max(300) });

const FIGMA = 'https://api.figma.com/v1';

async function figma<T>(path: string, token: string): Promise<T> {
  const res = await fetch(FIGMA + path, { headers: { 'X-Figma-Token': token }, cache: 'no-store' });
  if (res.status === 403 || res.status === 401) throw new FigmaError(403, 'Figma did not accept this access token. Create a new one in Figma → Settings → Security → Personal access tokens.');
  if (res.status === 404) throw new FigmaError(404, "Couldn't find that file or frame. Check the link, and that the token's Figma account can open the file.");
  if (res.status === 429) throw new FigmaError(429, 'Figma is limiting requests right now. Wait a minute and try again.');
  if (!res.ok) throw new FigmaError(502, `Figma returned an error (${res.status}). Try again.`);
  return res.json() as Promise<T>;
}
class FigmaError extends Error { constructor(public status: number, message: string) { super(message); } }

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Paste a Figma link and an access token.' }, { status: 400 });
  const { url, token } = parsed.data;
  const ref = parseFigmaUrl(url.trim());
  if (!ref) return NextResponse.json({ error: 'That is not a Figma file link. Copy it from Figma: right-click the frame → Copy link to selection.' }, { status: 400 });

  try {
    let root: FigmaNode | undefined;
    if (ref.nodeId) {
      const data = await figma<{ nodes: Record<string, { document: FigmaNode } | null> }>(`/files/${ref.key}/nodes?ids=${encodeURIComponent(ref.nodeId)}`, token.trim());
      root = data.nodes[ref.nodeId]?.document;
    } else {
      const data = await figma<{ document: FigmaNode }>(`/files/${ref.key}?depth=3`, token.trim());
      root = data.document;
    }
    const frame = root && pickFrame(root);
    if (!frame) return NextResponse.json({ error: 'No frame found there. Select a frame in Figma and copy its link.' }, { status: 404 });

    const { plan, renderIds } = planFromFigma(frame);
    // Ask Figma to render the pieces we can't rebuild as text or shapes (in batches).
    const urls: Record<string, string | null> = {};
    for (let i = 0; i < renderIds.length; i += 40) {
      const ids = renderIds.slice(i, i + 40).join(',');
      const r = await figma<{ images: Record<string, string | null> }>(`/images/${ref.key}?ids=${encodeURIComponent(ids)}&format=png&scale=2`, token.trim());
      Object.assign(urls, r.images);
    }
    const items = plan.items
      .map(it => {
        const id = (it as { figmaId?: string }).figmaId;
        if (!id) return it;
        const u = urls[id];
        return u ? { ...it, figmaId: undefined, src: `/api/import/figma/image?u=${encodeURIComponent(u)}` } : null;
      })
      .filter(Boolean);
    return NextResponse.json({ plan: { ...plan, items } });
  } catch (e) {
    if (e instanceof FigmaError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: (e as Error).message || 'Import failed. Try again.' }, { status: 500 });
  }
}
