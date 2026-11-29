import type { LibraryTemplate } from '@/lib/templates/splash-library';

type Searchable = Pick<LibraryTemplate, 'name' | 'category' | 'tags'> & {
  description?: string;
  spec?: { appName?: string; tagline?: string };
};

/** All the text a gallery card shows, lower-cased, so search matches what people can see. */
export function searchText(t: Searchable): string {
  // Tags are single tokens like "bubble-tea"; also index them with spaces so "bubble tea" matches.
  const spaced = t.tags.filter(tag => tag.includes('-')).map(tag => tag.replace(/-/g, ' '));
  return [t.name, t.category, ...t.tags, ...spaced, t.spec?.appName, t.spec?.tagline, t.description]
    .filter(Boolean).join(' ').toLowerCase();
}

/** Gallery search: an optional category, then a case-insensitive match on anything the card shows. */
export function filterTemplates<T extends Searchable>(templates: readonly T[], category: string | null | undefined, query: string): T[] {
  const q = query.trim().toLowerCase();
  return templates.filter(t => (!category || t.category === category) && (!q || searchText(t).includes(q)));
}
