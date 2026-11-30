'use client';

import { useMemo, useRef, useState } from 'react';
import { useDialogFocus } from '@/lib/shell/use-dialog-focus';
import { Code2, FileArchive, FileJson, Film, Globe, Image as ImageIcon, Smartphone, Sparkles, Tablet, X } from 'lucide-react';
import type { Project } from '@/types/project';
import { pickVideoFormat, recordVideo, renderPoster } from '@/lib/engine/canvas-render';
import { createZip } from '@/lib/zip';
import { buildLottie } from '@/lib/export/lottie';
import { buildNativeSplash, flutterNativeIcons, NATIVE_README, splashColor } from '@/lib/export/native-splash';
import { flutterFiles } from '@/lib/export/flutter';
import { track } from '@/lib/stats/client';

type Kind = 'video' | 'lottie' | 'flutter' | 'native' | 'bundle' | 'png' | 'html' | 'react' | 'json';

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'splash';

export function ExportDialog({ project, time, onClose }: { project: Project; time: number; onClose: () => void }) {
  const format = useMemo(() => (typeof window === 'undefined' ? null : pickVideoFormat()), []);
  const [kind, setKind] = useState<Kind>('video');
  const [width, setWidth] = useState(1080);
  const [fps, setFps] = useState(30);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const name = slug(project.name);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, onClose, !busy);

  const run = async () => {
    setBusy(true); setError(null); setProgress(0);
    try {
      if (kind === 'video') {
        abort.current = new AbortController();
        const { blob, ext } = await recordVideo(project, { width, fps, onProgress: setProgress, signal: abort.current.signal });
        download(blob, `${name}.${ext}`);
      } else if (kind === 'png') {
        download(await renderPoster(project, time, width), `${name}-${Math.round(time)}ms.png`);
      } else if (kind === 'bundle') {
        // Everything a developer needs, in one zip.
        const fetchCode = async (target: 'html' | 'react') => {
          const res = await fetch('/api/export', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project, target }),
          });
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Export failed');
          return res.text();
        };
        setProgress(0.2);
        const [html, tsx] = await Promise.all([fetchCode('html'), fetchCode('react')]);
        setProgress(0.6);
        const poster = new Uint8Array(await (await renderPoster(project, Math.round(project.duration * 0.7), 1080)).arrayBuffer());
        const component = (tsx.match(/export default (\w+)/) || [])[1] || 'Splash';
        const readme = `# ${project.name}

Animated splash screen exported from RippleOne (${project.canvas.width}×${project.canvas.height}, ${(project.duration / 1000).toFixed(1)}s).

` +
          `| File | Use |
|---|---|
| \`index.html\` | Open in any browser. Interactive: parallax on mouse / phone tilt, tap to replay. Add \`#once\` to play once, \`#t=1500\` to freeze a frame. |
` +
          `| \`${component}.tsx\` | React component: \`<${component} width={360} onComplete={() => …} />\` — show it at launch, then route to your app on \`onComplete\`. |
` +
          `| \`project.json\` | Re-open or edit in RippleOne. |
| \`poster.png\` | Static 1080px frame for app-store listings, \`launch_background\` or a native splash. |

` +
          `For a video, open this project in RippleOne and choose Export → Video.
`;
        download(createZip([
          { name: `${name}/index.html`, data: html },
          { name: `${name}/${component}.tsx`, data: tsx },
          { name: `${name}/project.json`, data: JSON.stringify(project, null, 2) },
          { name: `${name}/poster.png`, data: poster },
          { name: `${name}/README.md`, data: readme },
        ]), `${name}-code.zip`);
      } else if (kind === 'lottie') {
        const lottie = await buildLottie(project, { onProgress: setProgress });
        download(new Blob([JSON.stringify(lottie)], { type: 'application/json' }), `${name}.json`);
      } else if (kind === 'flutter') {
        // Lottie animation + widget + native launch-screen config, ready to drop into a Flutter app.
        const lottie = await buildLottie(project, { onProgress: p => setProgress(p * 0.8) });
        const bg = splashColor(project);
        const file = `${name.replace(/-/g, '_')}.json`;
        const { dart, nativeYaml, readme } = flutterFiles(project, file, bg);
        const icons = await flutterNativeIcons(project);
        setProgress(0.95);
        download(createZip([
          { name: `${name}_flutter/assets/splash/${file}`, data: JSON.stringify(lottie) },
          { name: `${name}_flutter/assets/splash/splash_icon.png`, data: icons.icon },
          { name: `${name}_flutter/assets/splash/splash_icon_android12.png`, data: icons.android12 },
          { name: `${name}_flutter/lib/splash_screen.dart`, data: dart },
          { name: `${name}_flutter/flutter_native_splash.yaml`, data: nativeYaml },
          { name: `${name}_flutter/README.md`, data: readme },
        ]), `${name}-flutter.zip`);
      } else if (kind === 'native') {
        const root = `${name}-native-splash`;
        const files = await buildNativeSplash(project, root, setProgress);
        files.push({ name: `${root}/README.md`, data: NATIVE_README(project.name, splashColor(project)) });
        download(createZip(files), `${root}.zip`);
      } else if (kind === 'json') {
        download(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }), `${name}.json`);
      } else {
        const res = await fetch('/api/export', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project, target: kind }),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Export failed');
        download(await res.blob(), kind === 'html' ? `${name}.html` : `${name}.tsx`);
      }
      track('export', { format: kind });
      onClose();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const OPTIONS: Array<{ k: Kind; icon: typeof Film; t: string; d: string }> = [
    { k: 'video', icon: Film, t: `Video (${format ? format.ext.toUpperCase() : 'unavailable'})`, d: format ? 'Rendered in your browser, ready for app stores and socials' : 'This browser cannot record video' },
    { k: 'lottie', icon: Sparkles, t: 'Lottie (.json)', d: 'Vector-timed animation for Android, iOS and web apps (lottie)' },
    { k: 'flutter', icon: Tablet, t: 'Flutter widget (.zip)', d: 'SplashScreen widget + Lottie asset + native launch-screen config' },
    { k: 'native', icon: Smartphone, t: 'Android & iOS launch screens (.zip)', d: 'Splash icon at every density, colours, theme, LaunchScreen.storyboard' },
    { k: 'bundle', icon: FileArchive, t: 'Code bundle (.zip)', d: 'HTML + React component + project JSON + poster PNG + README' },
    { k: 'png', icon: ImageIcon, t: 'PNG frame', d: `Still image of the current frame (${(time / 1000).toFixed(2)}s)` },
    { k: 'html', icon: Globe, t: 'Interactive HTML', d: 'One file · parallax on mouse & phone tilt · tap to replay' },
    { k: 'react', icon: Code2, t: 'React component', d: 'Drop-in .tsx splash for your app' },
    { k: 'json', icon: FileJson, t: 'Project file', d: 'Re-open or version-control the design' },
  ];

  return (
    <div className="st-dim" onPointerDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={dialogRef} className="st-dialog" role="dialog" aria-modal="true" aria-label="Export" tabIndex={-1}>
        <header>
          Export
          <button className="st-btn ghost icon" onClick={() => { abort.current?.abort(); onClose(); }} aria-label="Close"><X size={16} /></button>
        </header>
        <div className="body">
          {OPTIONS.map(o => (
            <button key={o.k} className={`st-opt${kind === o.k ? ' on' : ''}`} disabled={busy || (o.k === 'video' && !format)} onClick={() => setKind(o.k)}>
              <o.icon size={20} />
              <span><div className="t">{o.t}</div><div className="d">{o.d}</div></span>
            </button>
          ))}

          {(kind === 'video' || kind === 'png') && (
            <div style={{ display: 'flex', gap: 8, margin: '4px 0 6px' }}>
              <select className="st-select" value={width} onChange={e => setWidth(Number(e.target.value))} disabled={busy}>
                <option value={1080}>{project.canvas.width}×{project.canvas.height} (full)</option>
                <option value={720}>720 × {Math.round((720 * project.canvas.height) / project.canvas.width)}</option>
                <option value={540}>540 × {Math.round((540 * project.canvas.height) / project.canvas.width)}</option>
              </select>
              {kind === 'video' && (
                <select className="st-select" value={fps} onChange={e => setFps(Number(e.target.value))} disabled={busy}>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              )}
            </div>
          )}

          {busy && (kind === 'lottie' || kind === 'flutter' || kind === 'native') && (
            <>
              <div className="st-progress"><div style={{ width: `${Math.round(progress * 100)}%` }} /></div>
              <div role="status" style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Building… {Math.round(progress * 100)}%</div>
            </>
          )}
          {busy && kind === 'bundle' && <div style={{ fontSize: 12, color: 'var(--color-text-muted)', margin: '8px 0' }}>Packing code bundle…</div>}
          {busy && kind === 'video' && (
            <>
              <div className="st-progress"><div style={{ width: `${Math.round(progress * 100)}%` }} /></div>
              <div role="status" style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Rendering… {Math.round(progress * 100)}% (keep this tab open)</div>
            </>
          )}
          {error && <div role="alert" style={{ color: '#C4271D', fontSize: 12.5, margin: '6px 0' }}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
            {busy && kind === 'video'
              ? <button className="st-btn" onClick={() => abort.current?.abort()}>Cancel</button>
              : <button className="st-btn" onClick={onClose}>Close</button>}
            <button className="st-btn primary" onClick={run} disabled={busy || (kind === 'video' && !format)}>
              {busy ? 'Working…' : kind === 'video' ? 'Render video' : 'Export'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
