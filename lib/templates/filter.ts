import type { LibraryTemplate } from '@/lib/templates/splash-library';

/** Gallery search: an optional category, then a case-insensitive match on name, category or tags. */
export function filterTemplates<T extends Pick<LibraryTemplate, 'name' | 'category' | 'tags'>>(
  templates: readonly T[], category: string | null | undefined, query: string,
): T[] {
  const q = query.trim().toLowerCase();
  return templates.filter(t =>
    (!category || t.category === category) &&
    (!q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q) || t.tags.some(tag => tag.includes(q))));
}
