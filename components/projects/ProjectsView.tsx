'use client';

import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, FolderOpen, LayoutGrid, Plus, Upload } from 'lucide-react';
import { makeBackup, parseBackup, planRestore, restoreMessage } from '@/lib/projects/backup';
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

  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');

  function backup() {
    const blob = new Blob([makeBackup(projects)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `rippleone-projects-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setNote(`Downloaded a backup of ${projects.length} project${projects.length === 1 ? '' : 's'}.`);
  }

  async function restore(file: File) {
    try {
      const plan = planRestore(parseBackup(await file.text()), projects);
      for (const p of plan.write) localStorage.setItem(`project-${p.id}`, JSON.stringify(p));
      window.dispatchEvent(new StorageEvent('storage'));
      setNote(restoreMessage(plan));
    } catch (e) {
      setNote(e instanceof DOMException ? 'This browser is out of storage space. Delete some projects and try again.' : `Couldn't restore: ${(e as Error).message}`);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-sub">Splash screens you saved in this browser. They are not synced to an account, so export a project file to keep a copy or move it to another device.</p>
        </div>
        <div className="pj-actions">
          {projects.length > 0 && <button type="button" className="btn btn-sm" onClick={backup}><Download size={15} /> Back up all</button>}
          <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}><Upload size={15} /> Restore</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) restore(f); }} />
          <Link href="/" className="btn btn-primary btn-sm"><Plus size={15} /> New splash</Link>
        </div>
      </header>
      {note && <p className="pj-note" role="status" aria-live="polite">{note}</p>}
      <div className="tgrid-wrap">
        {projects.length === 0 ? (
          <div className="pj-empty">
            <span className="pj-empty-icon"><FolderOpen size={26} strokeWidth={1.8} /></span>
            <h2>No projects yet</h2>
            <p>Describe your app or pick a template, then press <b>Save</b> in the editor. Your splash screens will show up here.</p>
            <div className="pj-empty-actions">
              <Link href="/" className="td-btn primary"><Plus size={15} /> New splash</Link>
              <Link href="/templates" className="td-btn ghost"><LayoutGrid size={15} /> Browse templates</Link>
            </div>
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
