'use client';

import { useRef, useState } from 'react';
import { useDialogFocus } from '@/lib/shell/use-dialog-focus';
import { FileUp, Info, Link2, X } from 'lucide-react';
import type { Background, Layer, Project } from '@/types/project';
import { fileToPlan, inlineImages } from '@/lib/import/file-import';
import { planToLayers, type ImportPlan } from '@/lib/import/plan';
import { track } from '@/lib/stats/client';

export type ImportMode = 'replace' | 'add';
interface Props {
  project: Project;
  onClose: () => void;
  /** A RippleOne .json project file. */
  onProjectFile: (file: File) => void;
  onLayers: (layers: Layer[], background: Background | undefined, mode: ImportMode, name: string) => void;
}

const TOKEN_KEY = 'rippleone_figma_token';
const readToken = () => { try { return localStorage.getItem(TOKEN_KEY) ?? ''; } catch { return ''; } };

/** Bring a design in from Figma, Canva or any SVG / PNG / JPG, as animatable layers. */
export function ImportDialog({ project, onClose, onProjectFile, onLayers }: Props) {
  const [tab, setTab] = useState<'file' | 'figma'>('file');
  const [mode, setMode] = useState<ImportMode>('replace');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const [url, setUrl] = useState('');
  const [token, setToken] = useState(readToken);
  const [remember, setRemember] = useState(() => readToken() !== '');
  const input = useRef<HTMLInputElement>(null);

  const finish = (plan: ImportPlan, kind: string) => {
    onLayers(planToLayers(plan, project.canvas, project.duration), plan.background, mode, plan.name);
    track('import', { kind });
    onClose();
  };

  async function importFile(file: File) {
    setError('');
    if (/\.json$/i.test(file.name) || file.type === 'application/json') {
      onProjectFile(file);
      track('import', { kind: 'project file' });
      onClose();
      return;
    }
    setBusy('Reading your design…');
    try { finish(await fileToPlan(file, project.canvas), /\.svg$/i.test(file.name) || file.type === 'image/svg+xml' ? 'SVG' : 'image'); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  }

  async function importFigma() {
    setError('');
    setBusy('Asking Figma for the frame…');
    try {
      try { if (remember) localStorage.setItem(TOKEN_KEY, token.trim()); else localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ }
      const res = await fetch('/api/import/figma', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url.trim(), token: token.trim() }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Figma import failed. Try again.');
      const plan = data.plan as ImportPlan;
      setBusy('Downloading layers…');
      await inlineImages(plan, (d, n) => setBusy(`Downloading layers… ${d}/${n}`));
      finish(plan, 'Figma');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  }

  useDialogFocus(dialogRef, onClose, !busy);

  return (
    <div className="st-dim" onPointerDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={dialogRef} className="st-dialog im" role="dialog" aria-modal="true" aria-label="Import" tabIndex={-1}>
        <header>Import a design
          <button className="st-btn ghost icon" onClick={onClose} disabled={!!busy} aria-label="Close"><X size={16} /></button>
        </header>
        <div className="body">
          <div className="im-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'file'} className={tab === 'file' ? 'on' : ''} onClick={() => setTab('file')}><FileUp size={15} /> File</button>
            <button role="tab" aria-selected={tab === 'figma'} className={tab === 'figma' ? 'on' : ''} onClick={() => setTab('figma')}><Link2 size={15} /> Figma link</button>
          </div>

          {tab === 'file' ? (
            <>
              <label className={`im-drop${drag ? ' over' : ''}`}
                onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) importFile(f); }}>
                <FileUp size={26} />
                <strong>Drop a file or click to choose</strong>
                <span>SVG, PNG, JPG or WebP · RippleOne .json</span>
                <input ref={input} type="file" hidden accept=".svg,image/svg+xml,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,.json,application/json"
                  onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
              </label>
              <div className="im-help"><Info size={14} />
                <span><b>Figma:</b> select a frame → Export → <b>SVG</b> (each layer stays separate). <b>Canva:</b> Share → Download → <b>SVG</b> (Pro) or <b>PNG</b>.</span>
              </div>
            </>
          ) : (
            <div className="im-form">
              <label>Frame link
                <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://www.figma.com/design/…?node-id=12-34" disabled={!!busy} />
              </label>
              <label>Personal access token
                <input type="password" value={token} onChange={e => setToken(e.target.value)} placeholder="figd_…" autoComplete="off" disabled={!!busy} />
              </label>
              <label className="im-check"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember the token on this device</label>
              {remember && <p className="im-warn">Saved in this browser until you untick this. Don&apos;t remember it on a shared computer.</p>}
              <div className="im-help"><Info size={14} />
                <span>In Figma, right-click a frame → <b>Copy link to selection</b>. Make a token in Figma → Settings → Security → <b>Personal access tokens</b> (read-only file access is enough). The token is used for this import only and is not saved on our servers.</span>
              </div>
            </div>
          )}

          <div className="im-mode" role="radiogroup" aria-label="Where to put it">
            <label><input type="radio" name="im-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} /> Replace this design</label>
            <label><input type="radio" name="im-mode" checked={mode === 'add'} onChange={() => setMode('add')} /> Add as new layers</label>
          </div>

          {busy && <div className="im-status" role="status">{busy}</div>}
          {error && <div className="im-error" role="alert">{error}</div>}

          <div className="im-foot">
            <button className="st-btn" onClick={onClose} disabled={!!busy}>Cancel</button>
            {tab === 'file'
              ? <button className="st-btn primary" onClick={() => input.current?.click()} disabled={!!busy}>Choose file</button>
              : <button className="st-btn primary" onClick={importFigma} disabled={!!busy || !url.trim() || token.trim().length < 10}>{busy ? 'Importing…' : 'Import from Figma'}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
