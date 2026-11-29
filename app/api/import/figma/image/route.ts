import { NextRequest, NextResponse } from 'next/server';
import { isFigmaImageHost } from '@/lib/import/figma';

/** Fetch one Figma-rendered image for the browser. Only Figma's own image hosts are allowed. */
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get('u') || '';
  if (!isFigmaImageHost(u)) return NextResponse.json({ error: 'Not a Figma image.' }, { status: 400 });
  // No redirects: a redirect could point the server somewhere other than Figma.
  const res = await fetch(u, { cache: 'no-store', redirect: 'error' }).catch(() => null);
  if (!res) return NextResponse.json({ error: 'Could not download the image from Figma.' }, { status: 502 });
  if (!res.ok) return NextResponse.json({ error: 'Could not download the image from Figma.' }, { status: 502 });
  const type = res.headers.get('content-type') || 'image/png';
  if (!type.startsWith('image/')) return NextResponse.json({ error: 'Not an image.' }, { status: 400 });
  const buf = await res.arrayBuffer();
  if (buf.byteLength > 8 * 1024 * 1024) return NextResponse.json({ error: 'Image too large.' }, { status: 413 });
  return new NextResponse(buf, { headers: { 'content-type': type, 'cache-control': 'private, max-age=600' } });
}
