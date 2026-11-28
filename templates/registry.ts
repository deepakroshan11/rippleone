import type { Project } from '@/types/project';
import { LIBRARY_BY_SLUG, SPLASH_LIBRARY, type LibraryTemplate } from '@/lib/templates/splash-library';
import { templateProject } from '@/lib/templates/template-project';

// ============================================================
// SPLASH TEMPLATE REGISTRY
// Every template comes from the curated library (lib/templates/splash-library.ts),
// compiled by the layout engine — original artwork, no third-party brand marks.
// ============================================================

export interface TemplateDefinition {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  category: string;
  description: string;
  aspectRatio: '9:16';
  durationMs: number;
  orientation: 'portrait';
  tags: string[];
  isFeatured: boolean;
  isPremium: boolean;
  project: Project;
}

// ── Curated library (lib/templates/splash-library.ts), compiled by the layout engine ──

export function getTemplateProject(slug: string, variant = 0): Project | undefined {
  const t = LIBRARY_BY_SLUG[slug];
  return t ? templateProject(t, variant) : undefined;
}

function fromLibrary(t: LibraryTemplate): TemplateDefinition {
  const project = templateProject(t);
  return {
    id: t.slug,
    slug: t.slug,
    name: t.name,
    tagline: t.spec.tagline || '',
    category: t.category,
    description: t.description,
    aspectRatio: '9:16',
    durationMs: project.duration,
    orientation: 'portrait',
    tags: t.tags,
    isFeatured: false,
    isPremium: false,
    project,
  };
}

const LIBRARY_REGISTRY: Record<string, TemplateDefinition> =
  Object.fromEntries(SPLASH_LIBRARY.map(t => [t.slug, fromLibrary(t)]));

export const ALL_TEMPLATES_LIST = Object.values(LIBRARY_REGISTRY);

export function getTemplateDefinition(slug: string): TemplateDefinition | undefined {
  return LIBRARY_REGISTRY[slug];
}
