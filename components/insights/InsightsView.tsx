import { AlertTriangle, Monitor, Smartphone, Tablet } from 'lucide-react';
import type { Insights, Ranked } from '@/lib/stats/store';
import { VisitsChart } from '@/components/insights/VisitsChart';

const fmt = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

function ago(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

function Tile({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="ins-tile">
      <span className="ins-tile-label">{label}</span>
      <strong className="ins-tile-value">{fmt.format(value)}</strong>
      {note && <span className="ins-tile-note">{note}</span>}
    </div>
  );
}

/** Ranked list: name, bar and number per row, largest first, one colour. */
function RankCard({ title, rows, empty = 'Nothing yet' }: { title: string; rows: Ranked; empty?: string }) {
  const top = Math.max(1, ...rows.map(r => r.count));
  return (
    <section className="ins-card">
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="ins-empty">{empty}</p> : (
        <ul className="ins-rank">
          {rows.map(r => (
            <li key={r.label}>
              <span className="ins-rank-name">{r.label}</span>
              <span className="ins-rank-num">{r.count.toLocaleString('en')}</span>
              <span className="ins-rank-track" aria-hidden><span style={{ width: `${(r.count / top) * 100}%` }} /></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const DEVICE_ICON = { phone: Smartphone, tablet: Tablet, desktop: Monitor };

export function InsightsView({ data }: { data: Insights }) {
  const t = data.totals;
  const range = data.days === 1 ? 'today' : `in the last ${data.days} days`;
  return (
    <>
      <section className="ins-kpis" aria-label={`Totals ${range}`}>
        <Tile label="Visitors" value={t.visitors} note="different people" />
        <Tile label="Visits" value={t.visits} />
        <Tile label="Page views" value={t.pageViews} />
        <Tile label="AI designs" value={t.aiDesigns} note={t.aiErrors ? `${t.aiErrors} failed` : t.aiEdits ? `+${t.aiEdits} AI edits` : undefined} />
        <Tile label="Exports" value={t.exports} />
        <Tile label="Saves" value={t.saves} note={t.imports ? `${t.imports} imports` : undefined} />
      </section>

      <section className="ins-card ins-card-wide">
        <h2>{data.days === 1 ? 'Visits today, by hour' : `Visits per day, last ${data.days} days`}</h2>
        <VisitsChart series={data.series} hourly={data.days === 1} />
      </section>

      <div className="ins-grid">
        <RankCard title="Where they came from" rows={data.sources} />
        <RankCard title="Countries" rows={data.countries} />
        <RankCard title="Devices" rows={data.devices} />
        <RankCard title="Most opened templates" rows={data.templates} />
        <RankCard title="Pages" rows={data.pages} />
        <RankCard title="Exports" rows={data.exports} empty="No exports yet" />
      </div>

      <section className="ins-card ins-card-wide">
        <h2>Live activity <span className="ins-count">{data.feed.length} {data.feed.length === 1 ? 'visit' : 'visits'}</span></h2>
        {data.feed.length === 0 ? (
          <p className="ins-empty">No visits yet. When someone opens RippleOne, they show up here within seconds.</p>
        ) : (
          <ol className="ins-feed">
            {data.feed.map(v => {
              const Icon = DEVICE_ICON[v.device] ?? Monitor;
              return (
                <li key={v.id}>
                  <span className="ins-feed-icon" aria-hidden><Icon size={17} /></span>
                  <div className="ins-feed-main">
                    <p className="ins-feed-who">
                      <b>Visitor {v.visitor}</b>
                      {v.returning && <span className="ins-badge">returning</span>}
                      <time className="ins-feed-time" dateTime={new Date(v.end).toISOString()}>{ago(data.generatedAt - v.end)}</time>
                    </p>
                    <p className="ins-feed-meta">
                      {v.place} · {v.system}
                      {v.source === 'Direct' ? ' · direct visit' : v.source ? <> · from <b>{v.source}</b></> : null}
                    </p>
                    <ol className="ins-steps" aria-label="What they did">
                      {v.steps.map((s, i) => (
                        <li key={i} className={`ins-step ${s.kind}`}>
                          {s.kind === 'error' && <AlertTriangle size={12} aria-hidden />}{s.label}
                        </li>
                      ))}
                    </ol>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
