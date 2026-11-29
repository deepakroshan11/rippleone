import { describe, expect, it } from 'vitest';
import { applyOperations } from '@/lib/engine/apply-operations';
import { templateProject } from '@/lib/templates/template-project';
import { SPLASH_LIBRARY } from '@/lib/templates/splash-library';
import type { Layer } from '@/types/project';

const base = () => templateProject(SPLASH_LIBRARY[0]);

describe('applyOperations', () => {
  it('does not mutate the original project', () => {
    const project = base();
    const before = JSON.stringify(project);
    applyOperations(project, [{ type: 'remove_layer', layerId: project.layers[0].id }]);
    expect(JSON.stringify(project)).toBe(before);
  });

  it('removes a layer', () => {
    const project = base();
    const id = project.layers[0].id;
    const next = applyOperations(project, [{ type: 'remove_layer', layerId: id }]);
    expect(next.layers.find(l => l.id === id)).toBeUndefined();
    expect(next.layers).toHaveLength(project.layers.length - 1);
  });

  it('updates a layer', () => {
    const project = base();
    const id = project.layers[0].id;
    const next = applyOperations(project, [{ type: 'update_layer', layerId: id, changes: { opacity: 0.5 } }]);
    expect(next.layers.find(l => l.id === id)?.opacity).toBe(0.5);
  });

  it('gives an added layer a fresh id when the id is already taken', () => {
    const project = base();
    const copy = { ...project.layers[0] } as Layer;
    const next = applyOperations(project, [{ type: 'add_layer', layer: copy }]);
    expect(next.layers).toHaveLength(project.layers.length + 1);
    expect(new Set(next.layers.map(l => l.id)).size).toBe(next.layers.length);
  });
});
