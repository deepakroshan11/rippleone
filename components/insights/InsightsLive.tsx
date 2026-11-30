'use client';

import { useEffect, useState, useTransition, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

const RANGES: Array<[number, string]> = [[1, 'Today'], [7, '7 days'], [30, '30 days']];

/**
 * Time-range buttons and refresh for the insights page. The numbers below re-render on the server;
 * while new numbers load, the old ones stay on screen, slightly faded, so nothing jumps.
 */
export function InsightsLive({ days, generatedAt, children }: { days: number; generatedAt: number; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(generatedAt);

  // Fresh numbers every minute while the tab is open and visible.
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === 'visible') startTransition(() => router.refresh());
    }, 60_000);
    return () => clearInterval(id);
  }, [router]);

  const seconds = Math.max(0, Math.round((now - generatedAt) / 1000));
  const updated = seconds < 50 ? 'Updated just now' : `Updated ${Math.round(seconds / 60)} min ago`;

  return (
    <>
      <div className="ins-filters">
        <div className="ins-seg" role="group" aria-label="Time range">
          {RANGES.map(([d, label]) => (
            <button key={d} type="button" aria-pressed={days === d} className={days === d ? 'is-on' : undefined}
              onClick={() => startTransition(() => router.push(`${pathname}?r=${d}`, { scroll: false }))}>{label}</button>
          ))}
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setNow(Date.now()); startTransition(() => router.refresh()); }} disabled={pending}>
          <RefreshCw size={14} className={pending ? 'ins-spin' : undefined} /> Refresh
        </button>
        <span className="ins-updated" aria-live="polite">{pending ? 'Updating…' : updated}</span>
      </div>
      <div className={`ins-body${pending ? ' is-pending' : ''}`} aria-busy={pending}>{children}</div>
    </>
  );
}
