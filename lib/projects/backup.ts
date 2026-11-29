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
