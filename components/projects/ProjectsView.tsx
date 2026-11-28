'use client';

import { useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import type { Project } from '@/types/project';
import { TemplateMotionPlayer } from '@/components/templates/TemplateMotionPlayer';

/** Projects saved by the editor live in localStorage under `project-<id>`. */
function readRaw(): string {
  try {
    const entries: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('project-')) entries.push(localStorage.getItem(key) || '');
    }
    return `[${entries.filter(Boolean).join(',')}]`;
  } catch {
    return '[]';
  }
}
function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

function timeAgo(iso?: string): string {
  if (!iso) return '';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
}

export function ProjectsView() {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribe, readRaw, () => '[]');
  const projects = useMemo(() => {
    try {
      return (JSON.parse(raw) as Project[])
        .filter(p => p && p.layers && p.canvas)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    } catch {
      return [];
    }
  }, [raw]);

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-sub">Splash screens you saved in this browser.</p>
        </div>
        <Link href="/" className="btn btn-primary btn-sm"><Plus size={15} /> New splash</Link>
      </header>
      <div className="tgrid-wrap">
        {projects.length === 0 ? (
          <div className="empty-state">
            No saved projects yet. Describe your app on the home page, then press <b>Save</b> in the editor.
          </div>
        ) : (
          <div className="tgrid" style={{ marginTop: 18 }}>
            {projects.map(p => (
              <div key={p.id} className="tcard">
                <TemplateMotionPlayer project={p} onSelect={() => router.push(`/editor/new?saved=${encodeURIComponent(p.id)}`)} />
                <div className="tcard-name">{p.name}</div>
                <div className="tcard-cat">{timeAgo(p.updatedAt)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
