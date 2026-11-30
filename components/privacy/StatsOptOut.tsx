'use client';

import { useSyncExternalStore } from 'react';
import { browserOptedOut, setStatsTurnedOff, statsTurnedOff } from '@/lib/stats/client';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
type State = 'server' | 'browser' | 'off' | 'on';
const read = (): State => (browserOptedOut() ? 'browser' : statsTurnedOff() ? 'off' : 'on');

/** Lets a visitor stop (or restart) the anonymous visit counting on this device. */
export function StatsOptOut() {
  const state = useSyncExternalStore(subscribe, read, (): State => 'server');
  const toggle = (off: boolean) => { setStatsTurnedOff(off); listeners.forEach(fn => fn()); };
  if (state === 'server') return null;
  return (
    <div className="legal-optout" role="status">
      {state === 'browser' ? (
        <p>Your browser asks sites not to track you (Global Privacy Control or Do Not Track), so your visits are not counted.</p>
      ) : state === 'off' ? (
        <>
          <p><b>Counting is off on this device.</b> Your visits are not counted.</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(false)}>Turn counting back on</button>
        </>
      ) : (
        <>
          <p>Your visits on this device are counted anonymously.</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(true)}>Don&apos;t count my visits</button>
        </>
      )}
    </div>
  );
}
