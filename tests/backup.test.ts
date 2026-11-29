import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup, planRestore, restoreMessage } from '@/lib/projects/backup';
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

describe('restore merge rule', () => {
  it('adds new projects and lets the newer copy of the same project win', () => {
    const older = { ...a, updatedAt: '2026-01-01T00:00:00Z' }, newer = { ...a, updatedAt: '2026-06-01T00:00:00Z' };
    const fresh = { ...b, id: 'brand-new' };
    const plan = planRestore([newer, fresh], [older]);
    expect(plan.write.map(p => p.id)).toEqual([a.id, 'brand-new']);
    expect([plan.added, plan.updated, plan.kept]).toEqual([1, 1, 0]);
    const back = planRestore([older], [newer]);
    expect(back.write).toEqual([]);
    expect(back.kept).toBe(1);
    expect(restoreMessage(back)).toMatch(/kept as they were/);
  });
});
