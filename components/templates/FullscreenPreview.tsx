'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X } from 'lucide-react';
import type { Project } from '@/types/project';
import { TemplateMotionPlayer } from '@/components/templates/TemplateMotionPlayer';

interface Props {
  project: Project;
  onClose: () => void;
  /** Optional main action, e.g. "Use this template". */
  action?: { label: string; onClick: () => void };
}

/** Full-screen splash preview: plays from the start, tap to pause, Esc / ✕ to close. */
export function FullscreenPreview({ project, onClose, action }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  // Keep the latest onClose without re-running the full-screen effect when the parent re-renders.
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const el = ref.current;
    // Real full screen where the browser allows it (Android/desktop); iPhone just gets the overlay.
    el?.requestFullscreen?.().catch(() => { /* not allowed: the overlay still covers the page */ });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    // Leaving browser full screen (back gesture, F11, Esc) closes the preview too.
    const onFs = () => { if (!document.fullscreenElement) closeRef.current(); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      document.body.style.overflow = prevOverflow;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  return createPortal(
    <div ref={ref} className="fsp" role="dialog" aria-modal="true" aria-label={`${project.name} full-screen preview`}>
      <div className="fsp-bar">
        <button className="fsp-btn" onClick={() => setRun(r => r + 1)} aria-label="Replay"><RotateCcw size={18} /></button>
        <button className="fsp-btn" onClick={onClose} aria-label="Close preview"><X size={20} /></button>
      </div>
      <div className="fsp-phone">
        <TemplateMotionPlayer key={run} project={project} autoplayOnHover={false} autoPlay loop />
      </div>
      {action && <button className="fsp-action" onClick={action.onClick}>{action.label}</button>}
    </div>,
    document.body,
  );
}
