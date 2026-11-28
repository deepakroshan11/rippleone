import type { Layer, Project } from '@/types/project';

/** Pure, immutable editing operations used by the studio (each returns a new Project). */

let counter = 0;
export const newLayerId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Re-number zIndex to match array order (array order = stacking order, last on top). */
function normalize(layers: Layer[]): Layer[] {
  return layers.map((l, i) => (l.zIndex === i ? l : { ...l, zIndex: i }));
}

export function sortedLayers(project: Project): Layer[] {
  return [...project.layers].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
}

/** Shallow-merge a layer, merging nested props/animation/timeline/position/size. */
export function updateLayer(project: Project, id: string, changes: Partial<Layer> & Record<string, unknown>): Project {
  return {
    ...project,
    layers: project.layers.map(l => {
      if (l.id !== id) return l;
      const prev = l as unknown as Record<string, unknown>;
      const next: Record<string, unknown> = { ...prev, ...changes };
      for (const key of ['props', 'animation', 'timeline', 'position', 'size']) {
        const c = (changes as Record<string, unknown>)[key];
        if (c && typeof c === 'object') next[key] = { ...((prev[key] as object) || {}), ...(c as object) };
      }
      return next as unknown as Layer;
    }),
  };
}

export function removeLayer(project: Project, id: string): Project {
  return { ...project, layers: normalize(sortedLayers(project).filter(l => l.id !== id)) };
}

export function duplicateLayer(project: Project, id: string): { project: Project; newId?: string } {
  const list = sortedLayers(project);
  const i = list.findIndex(l => l.id === id);
  if (i < 0) return { project };
  const src = list[i];
  const copy: Layer = JSON.parse(JSON.stringify(src));
  copy.id = newLayerId(src.type);
  copy.name = `${src.name} copy`;
  copy.position = { x: src.position.x + 40, y: src.position.y + 40 };
  list.splice(i + 1, 0, copy);
  return { project: { ...project, layers: normalize(list) }, newId: copy.id };
}

/** Cut a clip in two at `time`: the first part keeps its entrance, the second its exit. */
export function splitLayer(project: Project, id: string, time: number): { project: Project; newId?: string } {
  const list = sortedLayers(project);
  const i = list.findIndex(l => l.id === id);
  if (i < 0) return { project };
  const src = list[i];
  const { start, duration } = src.timeline;
  if (time <= start + 50 || time >= start + duration - 50) return { project };
  const first: Layer = { ...src, timeline: { ...src.timeline, duration: time - start }, animation: { ...src.animation, exit: 'none', exitDuration: 0 } };
  const second: Layer = {
    ...JSON.parse(JSON.stringify(src)), id: newLayerId(src.type), name: `${src.name} (2)`,
    timeline: { ...src.timeline, start: time, duration: start + duration - time },
    animation: { ...src.animation, enter: 'none', enterDuration: 0 },
  };
  list.splice(i, 1, first, second);
  return { project: { ...project, layers: normalize(list) }, newId: second.id };
}

/** Move a layer up (toward the viewer) or down the stack. */
export function moveLayerZ(project: Project, id: string, dir: 1 | -1): Project {
  const list = sortedLayers(project);
  const i = list.findIndex(l => l.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return project;
  [list[i], list[j]] = [list[j], list[i]];
  return { ...project, layers: normalize(list) };
}

export function addLayer(project: Project, layer: Layer): Project {
  return { ...project, layers: normalize([...sortedLayers(project), layer]) };
}

/** Change total length; clips that run past the end are trimmed to fit. */
export function setDuration(project: Project, duration: number): Project {
  const d = Math.max(500, Math.min(30000, Math.round(duration)));
  return {
    ...project,
    duration: d,
    layers: project.layers.map(l => {
      const start = Math.min(l.timeline.start, d - 100);
      const dur = Math.max(100, Math.min(l.timeline.duration, d - start));
      return start === l.timeline.start && dur === l.timeline.duration ? l : { ...l, timeline: { ...l.timeline, start, duration: dur } };
    }),
  };
}
