'use client';

import { useMemo, useState, type ComponentType } from 'react';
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

export function TemplateGrid({ templates, centeredChips = false, search = false }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter(t =>
      (!active || t.category === active) &&
      (!q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q) || t.tags.some(tag => tag.includes(q))));
  }, [templates, active, query]);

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
        <span className="count-pill">{shown.length}</span>
      </div>
      {shown.length === 0 ? (
        <div className="empty-state">No templates match — try another word, or just describe your app.</div>
      ) : (
        <div className="tgrid">
          {shown.map(t => <TemplateCard key={t.slug} t={t} />)}
        </div>
      )}
    </div>
  );
}
