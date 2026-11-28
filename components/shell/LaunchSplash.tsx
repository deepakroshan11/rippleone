'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * RippleOne's own launch splash, shown on the home page once per browser tab.
 *
 * Brown screen → the letters of "RippleOne" come in one by one → the outer ring
 * comes in → the centre dot pops in and a beige wave spreads from it → the title
 * glides into the real home-page heading and the logo into the sidebar.
 *
 * The intro is pure CSS (transform + opacity only) so it starts on first paint and
 * stays smooth while the page underneath is still loading. The hand-off waits for
 * the wave to finish, then measures the real page elements so it lines up at any
 * screen size. Whether to show it is decided by the head script in app/layout.tsx
 * (lib/shell/launch.ts): <html data-launch="off"> for return visits, other pages
 * and reduced motion.
 */

const TITLE = 'RippleOne';
const TAGLINE = 'The Splash Screen Agent';
const HOLD_MS = 250;      // beige moment after the wave, before the hand-off
const HANDOFF_MS = 850;
const EASE = 'cubic-bezier(.65,0,.25,1)';

const noSubscribe = () => () => {};
const isOff = () => document.documentElement.dataset.launch === 'off';

function Logo() {
  return (
    <span className="ls-logo" aria-hidden="true">
      <i className="ls-ring" />
      <i className="ls-dot" />
    </span>
  );
}

export function LaunchSplash() {
  // Server render: always included (the head script hides it with CSS when not wanted).
  const off = useSyncExternalStore(noSubscribe, isOff, () => false);
  const [phase, setPhase] = useState<'play' | 'wave-done' | 'handoff' | 'out' | 'done'>('play');
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (off) return;
    const el = root.current;
    if (!el) return;
    const timers: number[] = [];
    let state: 'play' | 'handoff' | 'finished' = 'play';

    const finish = () => {
      if (state === 'finished') return;
      state = 'finished';
      document.documentElement.dataset.launch = 'off';
      setPhase('done');
    };

    const handoff = () => {
      if (state !== 'play') return;
      state = 'handoff';
      setPhase('handoff');
      const fly = (from: string, to: string, byFont: boolean) => {
        const a = el.querySelector<HTMLElement>(from);
        const b = document.querySelector<HTMLElement>(to);
        if (!a) return;
        const ra = a.getBoundingClientRect();
        const rb = b?.getBoundingClientRect();
        if (!b || !rb || !rb.width) {
          // No target on this screen (phones have no sidebar): shrink away.
          a.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.5)' }], { duration: 450, easing: EASE, fill: 'forwards' });
          return;
        }
        const s = byFont
          ? parseFloat(getComputedStyle(b).fontSize) / parseFloat(getComputedStyle(a).fontSize)
          : rb.height / ra.height;
        const dx = rb.left + rb.width / 2 - (ra.left + ra.width / 2);
        const dy = rb.top + rb.height / 2 - (ra.top + ra.height / 2);
        a.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${s})` }], { duration: HANDOFF_MS, easing: EASE, fill: 'forwards' });
      };
      fly('.ls-b .ls-title', '.ah-title', true);
      fly('.ls-b .ls-tag', '.ah-sub', true);
      fly('.ls-b .ls-logo', '.shell-mark', false);
      // The beige fades into the page's own Floral White.
      el.querySelector<HTMLElement>('.ls-wave')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, delay: 150, easing: 'ease-out', fill: 'forwards' });
      timers.push(window.setTimeout(finish, HANDOFF_MS + 60));
    };

    // Hand off only once the wave has really finished. If the page took longer to load
    // than the intro, this resolves straight away and the hand-off starts now.
    const wave = el.querySelector<HTMLElement>('.ls-wave')?.getAnimations()[0];
    const afterWave = () => {
      if (state !== 'play') return;
      setPhase('wave-done');
      timers.push(window.setTimeout(handoff, HOLD_MS));
    };
    if (wave) wave.finished.then(afterWave, () => {});
    else timers.push(window.setTimeout(afterWave, 3100));

    const skip = () => {
      if (state !== 'play') return;
      state = 'finished';
      timers.forEach(clearTimeout);
      setPhase('out');
      timers.push(window.setTimeout(() => { document.documentElement.dataset.launch = 'off'; setPhase('done'); }, 300));
    };
    // Only deliberate keys skip: shortcuts (e.g. starting a screen recording) must not.
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) skip();
    };
    window.addEventListener('keydown', onKey);
    el.addEventListener('pointerdown', skip);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('keydown', onKey);
      el.removeEventListener('pointerdown', skip);
    };
  }, [off]);

  if (off || phase === 'done') return null;

  return (
    <div ref={root} className={`ls is-${phase}`} role="presentation">
      <div className="ls-wave" aria-hidden="true" />
      <div className="ls-layer ls-a" aria-hidden="true">
        <Logo />
        <div className="ls-title">
          {[...TITLE].map((c, i) => <span key={i} style={{ animationDelay: `${150 + i * 60}ms` }}>{c}</span>)}
        </div>
        <div className="ls-tag">{TAGLINE}</div>
      </div>
      <div className="ls-layer ls-b" aria-hidden="true">
        <Logo />
        <div className="ls-title">{TITLE}</div>
        <div className="ls-tag">{TAGLINE}</div>
      </div>
      <span className="ls-skip">Tap to skip</span>
    </div>
  );
}
