import Link from 'next/link';
import type { Metadata } from 'next';
import { AppShell } from '@/components/shell/AppShell';

export const metadata: Metadata = { title: 'Page not found · RippleOne' };

export default function NotFound() {
  return (
    <AppShell>
      <section className="nf">
        <span className="nf-mark" aria-hidden="true"><i /></span>
        <h1>This page slipped away</h1>
        <p>The link may be old or mistyped. Pick a template or start a new splash instead.</p>
        <div className="nf-actions">
          <Link href="/templates" className="btn btn-primary">Browse templates</Link>
          <Link href="/" className="btn">New splash</Link>
        </div>
      </section>
    </AppShell>
  );
}
