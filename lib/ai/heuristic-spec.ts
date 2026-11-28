import { z } from 'zod';
import { SplashSpecSchema, type SplashSpec } from './splash-spec';
import { ICON_NAMES, type IconName } from '@/lib/graphics/icon-data';
import { LIBRARY_BY_SLUG, SPLASH_LIBRARY, type LibraryTemplate } from '@/lib/templates/splash-library';

/**
 * Template picking: shared by the AI fast path (validates the model's pick)
 * and the offline fallback (keyword-matches the prompt against the library).
 */

const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = z.string().trim().regex(HEX);

export const TemplatePickSchema = z.object({
  template: z.string().trim().refine(s => s in LIBRARY_BY_SLUG, 'template must be a slug from the catalog'),
  appName: z.string().trim().min(1).max(24),
  tagline: z.string().trim().max(48).optional().catch(undefined),
  monogram: z.string().trim().max(2).optional().catch(undefined),
  icon: z.enum(ICON_NAMES as [IconName, ...IconName[]]).optional().catch(undefined),
  footer: z.string().trim().max(32).optional().catch(undefined),
  palette: z.object({
    background: hex, backgroundEnd: hex, primary: hex, accent: hex, text: hex,
  }).optional().catch(undefined),
  rationale: z.string().max(400).optional().catch(undefined),
});
export type TemplatePick = z.infer<typeof TemplatePickSchema>;

/** Merge a pick onto its template. Sample monogram/footer are dropped so they never leak. */
export function specFromPick(pick: TemplatePick): SplashSpec {
  const base = LIBRARY_BY_SLUG[pick.template].spec;
  return SplashSpecSchema.parse({
    ...base,
    appName: pick.appName,
    tagline: pick.tagline || base.tagline,
    monogram: pick.monogram,
    icon: pick.icon ?? base.icon,
    footer: pick.footer,
    palette: pick.palette ?? base.palette,
    rationale: pick.rationale ?? base.rationale,
  });
}

// ---------- offline matcher ----------

const STOP = new Set(['a', 'an', 'the', 'my', 'app', 'for', 'splash', 'intro', 'screen', 'make', 'create', 'build', 'i', 'need', 'want', 'called', 'named', 'and', 'with', 'of', 'to']);

function words(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9-]+/).filter(w => w.length > 1 && !STOP.has(w));
}

/** Neutral look used when nothing in the prompt matches any template. */
const DEFAULT_SLUG = 'chat-tile';

/** Score every template by keyword overlap; returns best first (with scores). */
export function rankTemplates(prompt: string): Array<{ t: LibraryTemplate; score: number }> {
  const promptWords = words(prompt);
  const has = (kw: string) => promptWords.some(w => w === kw || (kw.length > 3 && w.startsWith(kw)) || (w.length > 3 && kw.startsWith(w)));
  const scored = SPLASH_LIBRARY.map((t, index) => {
    let score = 0;
    for (const tag of t.tags) if (has(tag)) score += 3;
    for (const w of words(t.category)) if (has(w)) score += 1;
    for (const w of words(t.description)) if (has(w)) score += 0.25;
    return { t, score, index };
  });
  return scored.sort((a, b) => b.score - a.score || a.index - b.index);
}

function extractName(prompt: string): string | null {
  const quoted = prompt.match(/["“']([^"”']{1,24})["”']/);
  if (quoted) return quoted[1].trim();
  const named = prompt.match(/\b(?:called|named|name is|brand name(?: is)?:?|brand:)\s+([A-Za-z0-9][\w&.-]{0,23})/i);
  if (named) return named[1];
  const dash = prompt.match(/^\s*([A-Z][\w&.-]{1,23})\s*[—–:,-]/);
  if (dash) return dash[1];
  const cap = prompt.split(/\s+/).find(w => /^[A-Z][A-Za-z0-9]{2,23}$/.test(w) && !STOP.has(w.toLowerCase()));
  return cap || null;
}

export function heuristicSpec(prompt: string, previous?: SplashSpec): SplashSpec {
  const tagMatch = prompt.match(/tagline[:\s]+["“]?([^"”\n.]{2,48})/i);
  const name = extractName(prompt);
  if (previous) {
    return SplashSpecSchema.parse({
      ...previous,
      appName: (name || previous.appName).slice(0, 24),
      tagline: tagMatch ? tagMatch[1].trim() : previous.tagline,
    });
  }
  const top = rankTemplates(prompt)[0];
  const best = top.score >= 1 ? top.t : LIBRARY_BY_SLUG[DEFAULT_SLUG];
  return specFromPick({
    template: best.slug,
    appName: (name || best.spec.appName).slice(0, 24),
    tagline: tagMatch ? tagMatch[1].trim() : undefined,
    rationale: `Built-in designer matched your description to the "${best.name}" template.`,
  });
}
