import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup } from '@/lib/projects/backup';
import { templateProject } from '@/lib/templates/template-project';
import { SPLASH_LIBRARY } from '@/lib/templates/splash-library';

const a = templateProject(SPLASH_LIBRARY[0]), b = templateProject(SPLASH_LIBRARY[1]);

describe('projects backup', () => {
  it('restores every project from a backup file', () => {
    expect(parseBackup(makeBackup([a, b])).map(p => p.id)).toEqual([a.id, b.id]);
  });

  it('also accepts a single exported project file', () => {
    expect(parseBackup(JSON.stringify(a)).map(p => p.id)).toEqual([a.id]);
  });

  it('skips invalid entries and rejects files with no projects', () => {
    const mixed = JSON.stringify({ projects: [a, { name: 'broken' }] });
    expect(parseBackup(mixed)).toHaveLength(1);
    expect(() => parseBackup('{"projects":[]}')).toThrow(/no RippleOne projects/);
    expect(() => parseBackup('not json')).toThrow(/not valid JSON/);
  });
});
