import { ProjectSchema } from '@/lib/validation/project-schema';
import type { Project } from '@/types/project';

/** One JSON file holding every saved project, so people can keep a copy or move to another browser. */
export function makeBackup(projects: Project[]): string {
  return JSON.stringify({ app: 'RippleOne', kind: 'projects-backup', version: 1, exportedAt: new Date().toISOString(), projects }, null, 2);
}

/** Accepts a backup file or a single exported project; returns only valid projects. */
export function parseBackup(text: string): Project[] {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('that file is not valid JSON.'); }
  const list = Array.isArray((data as { projects?: unknown })?.projects) ? (data as { projects: unknown[] }).projects : [data];
  const valid = list.map(p => ProjectSchema.safeParse(p)).filter(r => r.success).map(r => r.data as Project);
  if (!valid.length) throw new Error('no RippleOne projects found in that file.');
  return valid;
}

export type MergePlan = { write: Project[]; added: number; updated: number; kept: number };

/**
 * How a restore merges into what is already saved: new projects are added; when the same project
 * already exists, the newer copy (by last-edited time) wins, so restoring an old backup never
 * overwrites newer work.
 */
export function planRestore(incoming: Project[], existing: Pick<Project, 'id' | 'updatedAt'>[]): MergePlan {
  const have = new Map(existing.map(p => [p.id, p.updatedAt || '']));
  const plan: MergePlan = { write: [], added: 0, updated: 0, kept: 0 };
  for (const p of incoming) {
    if (!have.has(p.id)) { plan.write.push(p); plan.added++; }
    else if ((p.updatedAt || '') > (have.get(p.id) || '')) { plan.write.push(p); plan.updated++; }
    else plan.kept++;
  }
  return plan;
}

export function restoreMessage(plan: MergePlan): string {
  const parts = [
    plan.added && `${plan.added} added`,
    plan.updated && `${plan.updated} updated to the newer backup copy`,
    plan.kept && `${plan.kept} kept as they were (your saved copy is the same or newer)`,
  ].filter(Boolean);
  return `Restore complete: ${parts.join(', ')}.`;
}
