import { describe, expect, it } from 'vitest';
import { SPLASH_LIBRARY } from '@/lib/templates/splash-library';
import { templateProject } from '@/lib/templates/template-project';
import { filterTemplates } from '@/lib/templates/filter';
import { ProjectSchema } from '@/lib/validation/project-schema';
import { SplashSpecSchema } from '@/lib/ai/splash-spec';
import { CATEGORY_CHIPS } from '@/components/templates/TemplateGrid';

describe('template library', () => {
  it('has unique slugs', () => {
    const slugs = SPLASH_LIBRARY.map(t => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('builds a valid project for every template', () => {
    for (const t of SPLASH_LIBRARY) {
      const result = ProjectSchema.safeParse(templateProject(t));
      expect(result.success, `${t.slug}: ${result.success ? '' : JSON.stringify(result.error.issues[0])}`).toBe(true);
    }
  });

  // The schema quietly swaps unknown values for defaults (.catch), so a typo in a
  // layout, icon or colour would otherwise ship as a different design without any error.
  it('uses only values the spec schema accepts, so parsing changes nothing', () => {
    for (const t of SPLASH_LIBRARY) {
      expect(SplashSpecSchema.parse(t.spec), t.slug).toEqual(t.spec);
    }
  });

  it('puts every template in a category the gallery has a filter chip for', () => {
    const chips = new Set(CATEGORY_CHIPS.map(c => c.category));
    for (const t of SPLASH_LIBRARY) expect(chips.has(t.category), `${t.slug}: ${t.category}`).toBe(true);
  });

  it('survives a save and restore (JSON round trip) unchanged', () => {
    const project = templateProject(SPLASH_LIBRARY[0]);
    const restored = ProjectSchema.parse(JSON.parse(JSON.stringify(project)));
    expect(restored.layers).toEqual(project.layers);
    expect(restored.background).toEqual(project.background);
  });
});

describe('filterTemplates', () => {
  const list = [
    { name: 'Cinema Pop', category: 'Entertainment', tags: ['movies', 'tickets'] },
    { name: 'Fresh Basket', category: 'Food', tags: ['grocery', 'delivery'] },
    { name: 'Night Ride', category: 'Travel', tags: ['taxi'] },
  ];

  it('returns everything with no category and no query', () => {
    expect(filterTemplates(list, null, '')).toHaveLength(3);
  });

  it('filters by category', () => {
    expect(filterTemplates(list, 'Food', '').map(t => t.name)).toEqual(['Fresh Basket']);
  });

  it('matches name, category and tags, ignoring case and spaces', () => {
    expect(filterTemplates(list, null, '  CINEMA ').map(t => t.name)).toEqual(['Cinema Pop']);
    expect(filterTemplates(list, null, 'travel').map(t => t.name)).toEqual(['Night Ride']);
    expect(filterTemplates(list, null, 'deliv').map(t => t.name)).toEqual(['Fresh Basket']);
  });

  it('combines category and query, and can return nothing', () => {
    expect(filterTemplates(list, 'Food', 'taxi')).toEqual([]);
    expect(filterTemplates(list, null, 'zzz')).toEqual([]);
  });
});

describe('gallery search on the real library', () => {
  const slugs = (q: string) => filterTemplates(SPLASH_LIBRARY, null, q).map(t => t.slug);

  it('finds a template by the brand name its card shows (Nocturne → after-hours)', () => {
    expect(slugs('Nocturne')).toContain('after-hours');
  });

  it('finds a template by its tagline and by its description', () => {
    expect(slugs('going out, sorted')).toContain('after-hours');
    expect(slugs('lime accent rule')).toContain('after-hours');
  });

  it('matches hyphenated tags when people type them with a space', () => {
    expect(slugs('bubble tea')).toContain('bobaloo-liquid');
    expect(slugs('bubble-tea')).toContain('bobaloo-liquid');
    expect(slugs('smart home')).toContain('hearthly-orbit3d');
  });
});
