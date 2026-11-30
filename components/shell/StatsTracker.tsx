'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { track } from '@/lib/stats/client';

let last = { path: '', at: 0 };

/** Counts one page view per page change (anonymous; see lib/stats/client.ts). Renders nothing. */
export function StatsTracker() {
  const pathname = usePathname();
  useEffect(() => {
    const now = Date.now();
    // React runs effects twice in development; don't count the same page twice in a row.
    if (pathname === last.path && now - last.at < 1500) return;
    last = { path: pathname, at: now };
    track('page');
  }, [pathname]);
  return null;
}
