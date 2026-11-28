'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * RippleOne's own launch splash, shown on the home page once per browser tab.
 *
 * Brown screen → the letters of "RippleOne" come in one by one → the outer ring
 * draws itself → the centre dot pops in and a beige ripple spreads from it →
 * the title glides into the real home-page heading and the logo into the sidebar.
 *
 * The intro is pure CSS so it starts on first paint, before hydration. The
 * hand-off measures the real page elements, so it lines up at any screen size.
 * Whether to show it is decided by the inline script in app/layout.tsx, which
 * sets <html data-launch="off"> for return visits, other pages and reduced motion.
 */

const TITLE = 'RippleOne';
const TAGLINE = 'The Splash Screen Agent';
const HANDOFF_AT = 3050;
const HANDOFF_MS = 850;
const EASE = 'cubic-bezier(.65,0,.25,1)';

const noSubscribe = () => () => {};
const isOff = () => document.documentElement.dataset.launch === 'off';

function Logo() {
  return (
    <svg className="ls-logo" viewBox="0 0 100 100" aria-hidden="true">
      <circle className="ls-ring" cx="50" cy="50" r="43.5" pathLength={100} transform="rotate(-90 50 50)" />
      <circle className="ls-dot" cx="50" cy="50" r="21" />
    </svg>
  );
}

export function LaunchSplash() {
  // Server render: always included (the head script hides it with CSS when not wanted).
  const off = useSyncExternalStore(noSubscribe, isOff, () => false);
  const [phase, setPhase] = useState<'play' | 'handoff' | 'out' | 'done'>('play');
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (off) return;
    const el = root.current;
    if (!el) return;
    const timers: number[] = [];
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      document.documentElement.dataset.launch = 'off';
      setPhase('done');
    };

    const handoff = () => {
      setPhase('handoff');
      const fly = (from: string, to: string, byFont: boolean) => {
        const a = el.querySelector<HTMLElement>(from);
        const b = document.querySelector<HTMLElement>(to);
        if (!a) return;
        const ra = a.getBoundingClientRect();
        const rb = b?.getBoundingClientRect();
        if (!b || !rb || !rb.width) {
          // No target on this screen (e.g. phones have no sidebar): shrink away.
          a.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.5)' }], { duration: 500, easing: EASE, fill: 'forwards' });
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
      el.querySelector<HTMLElement>('.ls-b')?.animate(
        [{ backgroundColor: 'rgb(241, 230, 214)' }, { backgroundColor: 'rgba(241, 230, 214, 0)' }],
        { duration: 600, delay: 200, easing: 'ease-out', fill: 'forwards' },
      );
      timers.push(window.setTimeout(finish, HANDOFF_MS + 60));
    };

    const skip = () => {
      if (finished) return;
      timers.forEach(clearTimeout);
      setPhase('out');
      timers.push(window.setTimeout(finish, 300));
    };

    // The CSS intro started at first paint, which can be well before hydration (slow
    // networks, dev mode). Time the hand-off from the ripple animation's own clock.
    const ripple = el.querySelector('.ls-b')?.getAnimations()[0];
    const now = Number(document.timeline.currentTime ?? 0);
    const started = ripple?.startTime != null ? Number(ripple.startTime) : now;
    timers.push(window.setTimeout(handoff, Math.max(0, started + HANDOFF_AT - now)));
    window.addEventListener('keydown', skip);
    el.addEventListener('pointerdown', skip);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('keydown', skip);
      el.removeEventListener('pointerdown', skip);
    };
  }, [off]);

  if (off || phase === 'done') return null;

  return (
    <div ref={root} className={`ls is-${phase}`} role="presentation">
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
