import type { Project } from '@/types/project';
import type { LibraryTemplate } from '@/lib/templates/splash-library';
import { buildProjectFromSpec } from '@/lib/ai/spec-builder';
import { specVariant } from '@/lib/graphics/palette';

/** Fixed timestamp so server and client builds of a template are identical. */
const STAMP = '2026-11-28T00:00:00.000Z';

/** Build a template's project, optionally in one of its colour variants (0 = original). */
export function templateProject(t: Pick<LibraryTemplate, 'slug' | 'name' | 'description' | 'spec'>, variant = 0): Project {
  const project = buildProjectFromSpec(specVariant(t.spec, variant));
  return {
    ...project, id: `template-${t.slug}${variant ? `-v${variant}` : ''}`, name: `${t.spec.appName} — ${t.name}`,
    description: t.description, templateId: t.slug, createdAt: STAMP, updatedAt: STAMP,
  };
}
