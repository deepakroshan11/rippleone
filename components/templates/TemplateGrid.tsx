'use client';

import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useRouter } from 'next/navigation';
import {
  Clapperboard, Gamepad2, Gem, GraduationCap, HeartPulse, MessageCircle, Music, PartyPopper,
  Maximize2, Plane, Search, Shirt, ShoppingBag, Sparkles, Utensils, Wallet,
} from 'lucide-react';
import type { LibraryTemplate } from '@/lib/templates/splash-library';
import { templateProject } from '@/lib/templates/template-project';
import { paletteVariants } from '@/lib/graphics/palette';
import { TemplateMotionPlayer } from '@/components/templates/TemplateMotionPlayer';
import { FullscreenPreview } from '@/components/templates/FullscreenPreview';

type Icon = ComponentType<{ size?: number; strokeWidth?: number }>;

/** Category -> short chip label + icon. Order here is chip order. */
export const CATEGORY_CHIPS: Array<{ category: string; label: string; icon: Icon }> = [
  { category: 'Entertainment & Cinema', label: 'Entertainment', icon: Clapperboard },
  { category: 'Food & Drink', label: 'Food', icon: Utensils },
  { category: 'Finance', label: 'Finance', icon: Wallet },
  { category: 'Technology & AI', label: 'AI & Tech', icon: Sparkles },
  { category: 'Health & Fitness', label: 'Health', icon: HeartPulse },
  { category: 'Travel', label: 'Travel', icon: Plane },
  { category: 'Shopping', label: 'Shopping', icon: ShoppingBag },
  { category: 'Fashion & Retail', label: 'Fashion', icon: Shirt },
  { category: 'Social', label: 'Social', icon: MessageCircle },
  { category: 'Music & Audio', label: 'Music', icon: Music },
  { category: 'Gaming', label: 'Gaming', icon: Gamepad2 },
  { category: 'Education & Kids', label: 'Education', icon: GraduationCap },
  { category: 'Luxury & Lifestyle', label: 'Luxury', icon: Gem },
  { category: 'Festivals & Occasions', label: 'Festivals', icon: PartyPopper },
];

interface Props {
  templates: LibraryTemplate[];
  /** Centre the chips (home hero) vs. left-align them (templates page). */
  centeredChips?: boolean;
  /** Show a search box above the grid. */
  search?: boolean;
}

/** One template: live preview + colour-variant swatches. */
function TemplateCard({ t }: { t: LibraryTemplate }) {
  const router = useRouter();
  const variants = useMemo(() => paletteVariants(t.spec.palette), [t.spec.palette]);
  const [variant, setVariant] = useState(0);
  const project = useMemo(() => templateProject(t, variant), [t, variant]);
  const [full, setFull] = useState(false);
  const open = () => router.push(`/editor/template/${t.slug}${variant ? `?v=${variant}` : ''}`);
  return (
    <div className="tcard">
      <div className="tcard-media">
        <TemplateMotionPlayer key={variant} project={project} onSelect={open} />
        <button className="tcard-full" onClick={() => setFull(true)} aria-label={`Preview ${t.name} full screen`} title="Full-screen preview">
          <Maximize2 size={15} />
        </button>
      </div>
      {full && <FullscreenPreview project={project} onClose={() => setFull(false)} action={{ label: 'Use this template', onClick: open }} />}
      <div className="tcard-name">{t.name}</div>
      <div className="swatches" role="radiogroup" aria-label={`${t.name} colours`}>
        {variants.map((v, i) => (
          <button
            key={v.name + i}
            role="radio"
            aria-checked={i === variant}
            aria-label={`${v.name} colours`}
            title={v.name}
            className={`swatch${i === variant ? ' is-on' : ''}`}
            onClick={() => setVariant(i)}
            style={{ background: `linear-gradient(135deg, ${v.palette.background} 0 50%, ${v.palette.primary} 50% 100%)` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Cards are rendered in batches: building all ~280 live previews at once froze the page for seconds. */
const PAGE = 24;

export function TemplateGrid({ templates, centeredChips = false, search = false }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  // Back to the first batch whenever the filter changes.
  const filterKey = `${active ?? ''}|${query}`;
  const [seenKey, setSeenKey] = useState(filterKey);
  if (seenKey !== filterKey) { setSeenKey(filterKey); setLimit(PAGE); }
  const sentinel = useRef<HTMLDivElement>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter(t =>
      (!active || t.category === active) &&
      (!q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q) || t.tags.some(tag => tag.includes(q))));
  }, [templates, active, query]);
  const more = shown.length > limit;

  // Load the next batch shortly before the end of the grid scrolls into view.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setLimit(l => l + PAGE);
    }, { rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, limit]);

  return (
    <div className="tgrid-wrap">
      {search && (
        <label className="search-field" style={{ marginBottom: 16 }}>
          <Search size={15} />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search templates" aria-label="Search templates" />
        </label>
      )}
      <div className={`chips${centeredChips ? ' center' : ''}`}>
        {CATEGORY_CHIPS.map(({ category, label, icon: ChipIcon }) => (
          <button
            key={category}
            className={`chip${active === category ? ' is-on' : ''}`}
            onClick={() => setActive(a => (a === category ? null : category))}
            aria-pressed={active === category}
          >
            <ChipIcon size={14} strokeWidth={2} /> {label}
          </button>
        ))}
      </div>

      <div className="tgrid-head">
        <span>{active ? CATEGORY_CHIPS.find(c => c.category === active)?.label : 'Templates'}</span>
      </div>
      {shown.length === 0 ? (
        <div className="empty-state">No templates match — try another word, or just describe your app.</div>
      ) : (
        <>
          <div className="tgrid">
            {shown.slice(0, limit).map(t => <TemplateCard key={t.slug} t={t} />)}
          </div>
          {more && (
            <div ref={sentinel} className="tgrid-more">
              <button type="button" className="chip" onClick={() => setLimit(l => l + PAGE)}>Show more templates</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
