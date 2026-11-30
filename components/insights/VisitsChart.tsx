'use client';

import { useState } from 'react';

/** Round step for the y-axis: 1, 2, 5, 10, 20, 50… */
function niceStep(max: number): number {
  const raw = Math.max(1, max) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / pow;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * pow;
}

function dayLabel(key: string, long = false): string {
  const d = new Date(`${key}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return key;
  return new Intl.DateTimeFormat('en-GB', long ? { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
}

/**
 * Visits per day (or per hour for "Today"). One series, so no legend: the card title names it.
 * Columns are thin with a rounded top, the busiest one is labelled, and every value is in the table view.
 */
export function VisitsChart({ series, hourly }: { series: Array<{ label: string; visits: number }>; hourly: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...series.map(s => s.visits));
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const peak = max > 0 ? series.findIndex(s => s.visits === max) : -1;
  const every = hourly ? 3 : series.length > 14 ? 5 : 1;
  const name = (i: number) => (hourly ? `${series[i].label}–${String((i + 1) % 24).padStart(2, '0')}:00` : dayLabel(series[i].label, true));
  // Day number only, with the month on the first label and where the month changes, so labels fit on phones.
  const short = (i: number) => {
    if (hourly) return series[i].label.slice(0, 2);
    const [, month, day] = series[i].label.split('-');
    const prev = series[i - every]?.label.split('-')[1];
    return i === 0 || month !== prev ? dayLabel(series[i].label) : String(Number(day));
  };
  const total = series.reduce((sum, s) => sum + s.visits, 0);

  return (
    <figure className="ins-chart">
      <div className="ins-plot" role="group" aria-label={`Visits ${hourly ? 'per hour today' : 'per day'}: ${total} in total`} onPointerLeave={() => setActive(null)}>
        <div className="ins-yaxis" aria-hidden>
          {ticks.map(v => <span key={v} style={{ bottom: `${(v / top) * 100}%` }}>{v}</span>)}
        </div>
        <div className="ins-area">
          {ticks.map(v => <i key={v} className="ins-grid-line" style={{ bottom: `${(v / top) * 100}%` }} aria-hidden />)}
          <div className="ins-cols" style={{ gridTemplateColumns: `repeat(${series.length}, 1fr)` }}>
            {series.map((s, i) => (
              <div key={s.label} className={`ins-col${active === i ? ' is-active' : ''}`} tabIndex={0} role="img"
                aria-label={`${name(i)}: ${s.visits} ${s.visits === 1 ? 'visit' : 'visits'}`}
                onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(a => (a === i ? null : a))}>
                {s.visits > 0 && (
                  <span className="ins-bar" style={{ height: `${(s.visits / top) * 100}%` }}>
                    {i === peak && <b className="ins-cap">{s.visits}</b>}
                  </span>
                )}
              </div>
            ))}
          </div>
          {max === 0 && <p className="ins-chart-empty">No visits in this range yet</p>}
          {active !== null && (
            <div className="ins-tip" role="presentation"
              style={{ left: `${((active + 0.5) / series.length) * 100}%`, transform: `translateX(${active / series.length < 0.15 ? '-15%' : active / series.length > 0.85 ? '-85%' : '-50%'})` }}>
              <strong>{series[active].visits} {series[active].visits === 1 ? 'visit' : 'visits'}</strong>
              <span>{name(active)}</span>
            </div>
          )}
        </div>
      </div>
      <div className="ins-xaxis" aria-hidden style={{ gridTemplateColumns: `repeat(${series.length}, 1fr)` }}>
        {series.map((s, i) => <span key={s.label}>{i % every === 0 || i === series.length - 1 ? short(i) : ''}</span>)}
      </div>
      <details className="ins-table">
        <summary>Show as table</summary>
        <table>
          <thead><tr><th scope="col">{hourly ? 'Hour' : 'Day'}</th><th scope="col">Visits</th></tr></thead>
          <tbody>{series.map((s, i) => <tr key={s.label}><td>{name(i)}</td><td>{s.visits}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
