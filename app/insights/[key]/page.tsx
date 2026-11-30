import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { ADMIN_COOKIE, adminConfig, sameSecret, sessionValid } from '@/lib/stats/auth';
import { statsBackend } from '@/lib/stats/redis';
import { readInsights, statsTimeZone, type Insights } from '@/lib/stats/store';
import { InsightsLive } from '@/components/insights/InsightsLive';
import { InsightsView } from '@/components/insights/InsightsView';
import { LoginForm } from '@/components/insights/LoginForm';
import { login, logout } from './actions';

export const metadata: Metadata = {
  title: 'Insights · RippleOne',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

/**
 * The owner's private analytics page at /insights/<ADMIN_PATH>.
 * Wrong address: the normal 404. Right address without a valid login: only a password box.
 * Visitor data is read and rendered on the server after the login check, never before.
 */
export default async function InsightsPage({ params, searchParams }: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ r?: string | string[] }>;
}) {
  const { key } = await params;
  const { path, password } = adminConfig();
  if (!path || !password || !sameSecret(key, path)) notFound();

  if (!sessionValid((await cookies()).get(ADMIN_COOKIE)?.value, password)) {
    return <LoginForm action={login} pathKey={key} />;
  }

  const r = Number((await searchParams).r);
  const days = r === 1 || r === 30 ? r : 7;
  const backend = statsBackend();
  let data: Insights | null = null;
  let failed = false;
  if (backend) {
    try { data = await readInsights(backend, days, statsTimeZone()); } catch (e) {
      console.error('insights: could not read stats', (e as Error).message);
      failed = true;
    }
  }

  return (
    <main className="ins">
      <header className="ins-head">
        <div className="ins-brand">
          <span className="shell-mark" aria-hidden />
          <span>RippleOne</span>
          <span className="ins-title">Insights</span>
          <span className="ins-private">Only you can see this</span>
        </div>
        <form action={logout}>
          <button type="submit" className="btn btn-ghost btn-sm"><LogOut size={14} /> Log out</button>
        </form>
      </header>

      {!backend ? (
        <section className="ins-card ins-setup">
          <h2>Connect a database to start counting</h2>
          <p>The live site has nowhere to save visits yet. In Vercel, open your rippleone project, go to <b>Storage</b>, click <b>Create Database</b>, choose <b>Upstash for Redis</b> (free plan) and connect it to this project. Then redeploy. Visits start appearing here a minute later.</p>
        </section>
      ) : failed || !data ? (
        <section className="ins-card ins-setup" role="alert">
          <h2>Couldn&apos;t load the numbers</h2>
          <p>The stats database didn&apos;t answer. Try Refresh in a minute. If it keeps happening, check the Upstash database in Vercel → Storage.</p>
        </section>
      ) : (
        <InsightsLive days={days} generatedAt={data.generatedAt}>
          <InsightsView data={data} />
        </InsightsLive>
      )}

      <footer className="ins-foot">
        Anonymous counts: no names, emails, IP addresses or typed text. Bots, test browsers and people who opted out are not counted.
        {data ? <> Days run on {data.timeZone.replace('_', ' ')} time.</> : null}
      </footer>
    </main>
  );
}
