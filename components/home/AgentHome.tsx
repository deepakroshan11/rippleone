'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUp } from 'lucide-react';
import type { LibraryTemplate } from '@/lib/templates/splash-library';
import { AppShell, useStartPrompt } from '@/components/shell/AppShell';
import { TemplateGrid } from '@/components/templates/TemplateGrid';
import { RippleBadge } from '@/components/ai/RippleBadge';
import { GitHubConnect } from '@/components/home/GitHubConnect';
import { briefFromRepo, contextFromRepo, getConnection, type RepoSummary } from '@/lib/github/connection';

/** Ask the editor to put the connected repo's own icon into the generated splash. */
function requestRepoLogo() { try { sessionStorage.setItem('rippleone_use_repo_logo', '1'); } catch { /* ignore */ } }

const PLACEHOLDERS = [
  'Create a splash screen for my food delivery app, Bitebox',
  'A movie ticket booking app called Showtyme, bold red',
  'Calm meditation app named Stillwater, soft teal',
  'Grocery delivery in 10 minutes, bright and friendly',
];

/**
 * The "One" in the home title plays ball on top of "Ripple": the e stands on the R,
 * the n stands on the l, a thin net rises between them, and the O shrinks into a
 * small ball that they rally over the net (each player leans, steps or hops a little
 * to reach it). Touching the word sends everyone home and the ball grows back into
 * the O; when the cursor leaves (or a moment after the finger lifts) they go back up
 * one by one and start again. Every position is measured from the real glyphs, so it
 * lines up at any font size. Waits for the launch splash; stays still for reduced motion.
 */
type Pt = { x: number; y: number };
type Pose = { dx: number; dy: number; r: number; sx: number; sy: number };

const SHOT_MS = 700;            // one flight over the net
const RALLY_MS = SHOT_MS * 4;   // n → e → n → e, then it repeats
const ENTER_MS = 1600;          // going up to play, one by one
const BALL_EM = 0.2;            // ball diameter, in em
const BALL_SCALE = 0.27;        // how small the O gets
const EASE = 'cubic-bezier(.3,.7,.4,1)';

const P = (dx = 0, dy = 0, r = 0, sx = 1, sy = 1): Pose => ({ dx, dy, r, sx, sy });
const HERE: Pt = { x: 0, y: 0 };
const css = (p: Pose, at: Pt) =>
  `translate(${(at.x + p.dx).toFixed(2)}px, ${(at.y + p.dy).toFixed(2)}px) rotate(${p.r.toFixed(2)}deg) scale(${p.sx}, ${p.sy})`;
/** Where a point given relative to a player's feet ends up in a pose (the feet are the transform origin). */
const place = (feet: Pt, p: Pose, local: Pt): Pt => {
  const a = (p.r * Math.PI) / 180, x = local.x * p.sx, y = local.y * p.sy;
  return { x: feet.x + p.dx + x * Math.cos(a) - y * Math.sin(a), y: feet.y + p.dy + x * Math.sin(a) + y * Math.cos(a) };
};
/** A point along a throw from a to b (u = 0…1) that passes apexY halfway. */
const arc = (a: Pt, b: Pt, apexY: number, u: number): Pt => {
  const h = (a.y + b.y) / 2 - apexY;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u - 4 * h * u * (1 - u) };
};

type Court = { fs: number; oHome: Pt; nAt: Pt; eAt: Pt; nFeet: Pt; eFeet: Pt; nHit: Pt; eHit: Pt; netTop: number };

function PlayfulOne() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const word = ref.current;
    const title = word?.closest('h1');
    const ripple = word?.querySelector<HTMLElement>('.ah-ripple');
    const probe = word?.querySelector<HTMLElement>('.ah-base');
    const net = word?.querySelector<HTMLElement>('.ah-net');
    const zone = word?.querySelector<HTMLElement>('.ah-zone');
    const letters = word ? [...word.querySelectorAll<HTMLElement>('.ah-one i')] : [];
    if (!word || !title || !ripple || !probe || !net || !zone || letters.length !== 3) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // In code, "n" is the left player and "e" the right one. The e letter plays on the
    // left (standing on the R) and the n letter on the right (on the l).
    const [O, nLetter, eLetter] = letters;
    // While "One" is away playing, the title glides so "Ripple" sits in the middle of the page
    // (lined up with the tagline and the prompt box), and glides back when "One" returns.
    const sub = title;
    const n = eLetter, e = nLetter;
    const pen = document.createElement('canvas').getContext('2d');
    let anims: Animation[] = [];
    let state: 'idle' | 'play' | 'home' = 'idle';
    let timer: number | undefined;
    let ballTimer: number | undefined;
    let lastWidth = window.innerWidth;

    const measure = (): Court | null => {
      const text = ripple.firstChild;
      if (!pen || !(text instanceof Text) || text.length < 5) return null;
      const cs = getComputedStyle(title);
      const fs = parseFloat(cs.fontSize);
      pen.font = `${cs.fontStyle} ${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
      const ink = (c: string) => {
        const m = pen.measureText(c);
        return { up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight };
      };
      const tr = title.getBoundingClientRect();
      // Layout boxes (unaffected by any running transform), in viewport coordinates.
      const box = (el: HTMLElement) => ({ x: tr.left + el.offsetLeft + el.offsetWidth / 2, top: tr.top + el.offsetTop, w: el.offsetWidth });
      const range = document.createRange();
      const glyphX = (i: number) => {
        range.setStart(text, i); range.setEnd(text, i + 1);
        const r = range.getBoundingClientRect();
        return (r.left + r.right) / 2;
      };
      const baseY = probe.getBoundingClientRect().top;
      const [bO, bN, bE] = [O, n, e].map(box);
      const iO = ink('O'), iN = ink('e'), iE = ink('n');
      // The players stand on the R and on the l of "Ripple" (a hair above, so the
      // letters don't merge); they pivot on their feet.
      const lift = 0.035 * fs;
      const nFeet = { x: glyphX(0), y: baseY - ink('R').up - lift };
      const eFeet = { x: glyphX(4), y: baseY - ink('l').up - lift };
      n.style.transformOrigin = `${bN.w / 2}px ${baseY - bN.top}px`;
      e.style.transformOrigin = `${bE.w / 2}px ${baseY - bE.top}px`;
      // The O turns into a ball around its own centre.
      const oY = baseY - (iO.up - iO.down) / 2;
      O.style.transformOrigin = `${bO.w / 2}px ${oY - bO.top}px`;
      O.style.setProperty('--ball-x', `${bO.w / 2}px`);
      O.style.setProperty('--ball-y', `${oY - bO.top}px`);
      O.style.setProperty('--ball-d', `${(BALL_EM * fs) / BALL_SCALE}px`);
      // The net stands on the letters in the middle of the court.
      const court = Math.min(nFeet.y, eFeet.y);
      const netTop = court - 0.24 * fs;
      const netBottom = baseY - ink('p').up;
      const netW = Math.max(1.5, 0.03 * fs);
      const netX = (nFeet.x + eFeet.x) / 2;
      Object.assign(net.style, {
        left: `${netX - netW / 2 - tr.left}px`, top: `${netTop - tr.top}px`,
        width: `${netW}px`, height: `${Math.max(4, netBottom - netTop)}px`,
      });
      // Touch area: the word plus the air above it where they play, so it stays put while letters move.
      const wr = word.getBoundingClientRect();
      const zoneTop = court - 0.95 * fs;
      Object.assign(zone.style, {
        left: `${wr.left - tr.left - 0.1 * fs}px`, top: `${zoneTop - tr.top}px`,
        width: `${wr.width + 0.2 * fs}px`, height: `${wr.bottom - zoneTop}px`,
      });
      const ballR = (BALL_EM * fs) / 2;
      return {
        fs, nFeet, eFeet, netTop,
        oHome: { x: bO.x, y: oY },
        nAt: { x: nFeet.x - bN.x, y: nFeet.y - baseY },
        eAt: { x: eFeet.x - bE.x, y: eFeet.y - baseY },
        nHit: { x: iN.w / 2 + ballR, y: -0.5 * iN.up },
        eHit: { x: -(iE.w / 2 + ballR), y: -0.5 * iE.up },
      };
    };

    const stopAll = () => {
      window.clearTimeout(ballTimer);
      anims.forEach(a => a.cancel());
      anims = [];
      O.classList.remove('is-ball');
    };

    const enter = () => {
      window.clearTimeout(timer);
      const c = measure();
      if (!c) return;
      stopAll();
      state = 'play';
      const { fs } = c;
      const keys = (at: Pt, list: [number, Pose][]): Keyframe[] => list.map(([offset, p]) => ({ offset, transform: css(p, at), easing: EASE }));
      const ball = (pt: Pt, s = BALL_SCALE, r = 0) =>
        `translate(${(pt.x - c.oHome.x).toFixed(2)}px, ${(pt.y - c.oHome.y).toFixed(2)}px) rotate(${r}deg) scale(${s}, ${s})`;
      /** A hop from one spot to another between offsets t0 and t1, tilting on the way. */
      const hop = (from: Pt, to: Pt, tilt: number, t0: number, t1: number): Keyframe[] =>
        Array.from({ length: 7 }, (_, k) => {
          const u = k / 6;
          return { offset: t0 + (t1 - t0) * u, transform: css(P(0, 0, tilt * Math.sin(Math.PI * u)), arc(from, to, Math.min(from.y, to.y) - 0.32 * fs, u)), easing: 'linear' };
        });

      // Four different hits so both players have to move: a normal hit, a jump,
      // a low lunge and a step forward. The ball meets each player's hitting side.
      const hitN0 = P(0, 0, 16, 1.04, 0.97);
      const hitE1 = P(0, -0.17 * fs, -16, 0.96, 1.06);
      const hitN2 = P(0.06 * fs, 0, 22, 1.04, 0.86);
      const hitE3 = P(-0.09 * fs, 0, -16, 1.02, 0.97);
      const C = [place(c.nFeet, hitN0, c.nHit), place(c.eFeet, hitE1, c.eHit), place(c.nFeet, hitN2, c.nHit), place(c.eFeet, hitE3, c.eHit)];
      const READY = P(), BOB = P(0, 0, 0, 1.05, 0.93);

      // 1) going up, one by one: n, then e, then the net, then the O becomes the ball and flies to n.
      const once = { duration: ENTER_MS, fill: 'forwards' as const };
      anims.push(n.animate([
        ...hop(HERE, c.nAt, -24, 0, 0.26),
        ...keys(c.nAt, [[0.32, P(0, 0, 0, 1.12, 0.86)], [0.38, READY], [0.62, BOB], [0.72, READY], [0.9, P(0, 0, -12, 1.02, 0.96)], [1, hitN0]]),
      ], once));
      anims.push(e.animate([
        ...keys(HERE, [[0, READY]]),
        ...hop(HERE, c.eAt, 24, 0.18, 0.42),
        ...keys(c.eAt, [[0.48, P(0, 0, 0, 1.12, 0.86)], [0.54, READY], [0.78, BOB], [0.88, READY], [1, READY]]),
      ], once));
      anims.push(net.animate([
        { offset: 0, opacity: 0, transform: 'scaleY(0)' },
        { offset: 0.44, opacity: 0, transform: 'scaleY(0)', easing: 'ease-out' },
        { offset: 0.54, opacity: 1, transform: 'scaleY(1.18)', easing: 'ease-out' },
        { offset: 0.6, opacity: 1, transform: 'scaleY(1)' },
        { offset: 1, opacity: 1, transform: 'scaleY(1)' },
      ], once));
      const serveApex = Math.min(c.oHome.y, C[0].y) - 0.5 * fs;
      anims.push(O.animate([
        { offset: 0, transform: ball(c.oHome, 1), easing: EASE },
        { offset: 0.56, transform: ball(c.oHome, 1), easing: EASE },
        { offset: 0.64, transform: ball({ x: c.oHome.x, y: c.oHome.y - 0.06 * fs }, BALL_SCALE * 0.8, -40), easing: EASE },
        { offset: 0.7, transform: ball(c.oHome), easing: EASE },
        ...Array.from({ length: 10 }, (_, k) => ({ offset: 0.74 + 0.26 * (k / 10), transform: ball(arc(c.oHome, C[0], serveApex, k / 10)), easing: 'linear' })),
        { offset: 1, transform: ball(C[0]) },
      ], once));
      ballTimer = window.setTimeout(() => O.classList.add('is-ball'), ENTER_MS * 0.6);
      if (sub) {
        const r = ripple.getBoundingClientRect(), one = word.querySelector('.ah-one')!.getBoundingClientRect();
        const dx = (r.left + one.right) / 2 - (r.left + r.right) / 2;
        anims.push(sub.animate([
          { offset: 0, transform: 'translateX(0px)' },
          { offset: 0.08, transform: 'translateX(0px)', easing: 'cubic-bezier(.45,0,.2,1)' },
          { offset: 0.42, transform: `translateX(${dx.toFixed(1)}px)` },
          { offset: 1, transform: `translateX(${dx.toFixed(1)}px)` },
        ], once));
      }

      // 2) the rally, on loop, starting the moment n hits the serve.
      const loop = { duration: RALLY_MS, delay: ENTER_MS, iterations: Infinity };
      anims.push(n.animate(keys(c.nAt, [
        [0, hitN0], [0.07, P(0.01 * fs, 0, 6)], [0.16, READY], [0.27, BOB], [0.35, READY],
        [0.41, P(0.02 * fs, 0, -12, 1.03, 0.9)], [0.5, hitN2], [0.57, P(0.03 * fs, 0, 8, 1.02, 0.94)], [0.66, READY],
        [0.77, BOB], [0.84, READY], [0.91, P(0, 0, -12, 1.02, 0.96)], [1, hitN0],
      ]), loop));
      anims.push(e.animate(keys(c.eAt, [
        [0, READY], [0.07, BOB], [0.15, P(0, 0, 10, 1.05, 0.88)], [0.25, hitE1], [0.31, P(0, -0.06 * fs, -6, 0.98, 1.03)],
        [0.37, P(0, 0, 0, 1.1, 0.88)], [0.43, READY], [0.55, BOB], [0.62, READY],
        [0.67, P(-0.04 * fs, 0, 12, 1.02, 0.96)], [0.75, hitE3], [0.82, P(-0.05 * fs, 0, -5)], [0.92, READY], [1, READY],
      ]), loop));
      const flight: Keyframe[] = [];
      C.forEach((a, i) => {
        const b = C[(i + 1) % 4];
        const apex = Math.min(c.netTop - 0.3 * fs, Math.min(a.y, b.y) - 0.15 * fs);
        for (let k = 0; k < 12; k++) flight.push({ offset: (i + k / 12) / 4, transform: ball(arc(a, b, apex, k / 12)), easing: 'linear' });
      });
      flight.push({ offset: 1, transform: ball(C[0]) });
      anims.push(O.animate(flight, loop));
    };

    // Touch: everyone goes home and the ball grows back into the O.
    const goHome = () => {
      window.clearTimeout(timer);
      if (state === 'home') return;
      const was = state;
      state = 'home';
      if (was === 'idle') return;
      const fs = parseFloat(getComputedStyle(title).fontSize);
      const now = [O, n, e].map(l => getComputedStyle(l).transform);
      const subNow = sub ? getComputedStyle(sub).transform : 'none';
      const netStyle = getComputedStyle(net);
      const netNow = { opacity: netStyle.opacity, transform: netStyle.transform };
      stopAll();
      [O, n, e].forEach((l, k) => {
        const t = now[k];
        if (!t || t === 'none') return;
        const m = new DOMMatrixReadOnly(t);
        const s = Math.hypot(m.a, m.b);
        const mid = `translate(${(m.e * 0.45).toFixed(1)}px, ${(m.f * 0.45 - 0.22 * fs).toFixed(1)}px) rotate(0deg) scale(${k === 0 ? ((s + 1) / 2).toFixed(3) : 1})`;
        l.animate([{ transform: t }, { transform: mid, offset: 0.5 }, { transform: 'none' }], { duration: 520, easing: EASE });
      });
      if (sub && subNow && subNow !== 'none') sub.animate([{ transform: subNow }, { transform: 'translateX(0px)' }], { duration: 520, easing: EASE });
      if (Number(netNow.opacity) > 0) {
        net.animate([{ opacity: netNow.opacity, transform: netNow.transform === 'none' ? 'scaleY(1)' : netNow.transform }, { opacity: 0, transform: 'scaleY(0)' }], { duration: 240, easing: 'ease-in' });
      }
    };
    // Let go: after a moment they go back up and play again.
    const comeBack = (ev: PointerEvent) => {
      if (state !== 'home') return;
      window.clearTimeout(timer);
      timer = window.setTimeout(enter, ev.pointerType === 'mouse' ? 600 : 1500);
    };
    // Only a width change moves the letters (phones fire resize when the address bar hides).
    const onResize = () => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      if (state === 'play') enter();
    };

    // Start once the launch splash has handed over (or straight away if there is none).
    const html = document.documentElement;
    const begin = () => document.fonts.ready.then(() => {
      if (state === 'idle') timer = window.setTimeout(enter, 1500);
    });
    let mo: MutationObserver | undefined;
    if (html.dataset.launch === 'off' || !document.querySelector('.ls')) begin();
    else {
      mo = new MutationObserver(() => { if (html.dataset.launch === 'off') { mo?.disconnect(); begin(); } });
      mo.observe(html, { attributes: true, attributeFilter: ['data-launch'] });
    }

    word.addEventListener('pointerenter', goHome);
    word.addEventListener('pointerdown', goHome);
    word.addEventListener('pointerleave', comeBack);
    word.addEventListener('pointercancel', comeBack);
    window.addEventListener('resize', onResize);
    return () => {
      mo?.disconnect();
      window.clearTimeout(timer);
      stopAll();
      word.removeEventListener('pointerenter', goHome);
      word.removeEventListener('pointerdown', goHome);
      word.removeEventListener('pointerleave', comeBack);
      word.removeEventListener('pointercancel', comeBack);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <span ref={ref} className="ah-word" aria-hidden="true">
      <span className="ah-ripple">Ripple</span>
      <span className="ah-base" />
      <span className="ah-one"><i>O</i><i>n</i><i>e</i></span>
      <i className="ah-net" />
      <i className="ah-zone" />
    </span>
  );
}

type Msg = { role: 'user' | 'assistant'; text: string; suggestions?: string[] };

export function AgentHome({ templates }: { templates: LibraryTemplate[] }) {
  const start = useStartPrompt();
  const [prompt, setPrompt] = useState('');
  const [online, setOnline] = useState<boolean | null>(null);
  const [hint, setHint] = useState(0);
  const [chat, setChat] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);

  async function send(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    const next: Msg[] = [...chat, { role: 'user', text: value }];
    const repoNow = getConnection();
    setChat(next);
    setPrompt('');
    setBusy(true);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.map(({ role, text }) => ({ role, text })), repo: repoNow ? contextFromRepo(repoNow) : undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'failed');
      setChat([...next, { role: 'assistant', text: data.reply, suggestions: data.suggestions }]);
      if (data.action === 'build' && data.brief) { if (repoNow) requestRepoLogo(); setOpening(true); start(data.brief); }
      else setBusy(false);
    } catch {
      // Chat unavailable: fall back to building straight from what was typed.
      setOpening(true);
      start(next.filter(m => m.role === 'user').map(m => m.text).join('. '));
    }
  }

  function makeFromRepo(s: RepoSummary) {
    setChat(c => [...c, { role: 'assistant', text: `Building a splash for ${s.appName} from ${s.fullName}…` }]);
    setBusy(true);
    requestRepoLogo();
    setOpening(true);
    start(briefFromRepo(s, prompt));
  }

  useEffect(() => {
    fetch('/api/ai/status').then(r => r.json())
      .then(s => setOnline(s.engine !== 'built-in'))
      .catch(() => setOnline(false));
    const id = setInterval(() => setHint(h => (h + 1) % PLACEHOLDERS.length), 4000);
    return () => clearInterval(id);
  }, []);

  return (
    <AppShell>
      <style>{CSS}</style>
      <section className="ah-hero">
        <h1 className="ah-title" aria-label="RippleOne"><PlayfulOne /></h1>
        <p className="ah-sub">The Splash Screen Agent</p>

        {chat.length > 0 && (
          <div className="ah-chat" aria-live="polite">
            {chat.map((m, i) => (
              <div key={i} className={`ah-msg ${m.role}`}>
                <div className="ah-bubble">{m.text}</div>
                {m.suggestions && i === chat.length - 1 && !busy && (
                  <div className="ah-sugs">
                    {m.suggestions.map(s => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}
                  </div>
                )}
              </div>
            ))}
            {busy && (opening
              ? <div className="ah-msg assistant"><div className="ah-bubble ah-opening"><i className="ah-spin" />Opening your editor…</div></div>
              : <div className="ah-msg assistant"><div className="ah-bubble ah-typing" aria-label="Thinking"><span /><span /><span /></div></div>)}
          </div>
        )}

        <form className="ah-composer" onSubmit={e => { e.preventDefault(); send(prompt); }}>
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(prompt); }
            }}
            placeholder={chat.length ? 'Reply…' : PLACEHOLDERS[hint]}
            rows={3}
            maxLength={1500}
            aria-label="Describe your app"
            autoFocus
          />
          <div className="ah-bar">
            <span className="ah-tip">Name · what it does · vibe</span>
            <span className="ah-right">
              <GitHubConnect onMakeSplash={makeFromRepo} onAsk={send} />
              <RippleBadge online={online} />
              <button type="submit" className="ah-send" disabled={!prompt.trim() || busy} aria-label="Generate splash">
                <ArrowUp size={16} strokeWidth={2.4} />
              </button>
            </span>
          </div>
        </form>
        <Link className="ah-import" href="/editor/new?import=1">
          <span className="ah-q">Have a design already?</span>
          <span className="ah-cta"><b>Import from <span className="ah-brand">Figma</span> or <span className="ah-brand b2">Canva</span></b> <ArrowRight className="ah-arrow" size={14} strokeWidth={2.2} /></span>
        </Link>
      </section>

      <TemplateGrid templates={templates} centeredChips />
    </AppShell>
  );
}

const CSS = `
/* at least ~1 title-height of air on top: the letters play ball up there (short landscape phones) */
.ah-hero { max-width: 660px; margin: 0 auto; padding: max(13vh, 84px) 16px 8px; text-align: center; overflow-x: clip; }
.ah-title { font-family: var(--font-serif); font-weight: 400; font-size: 72px; line-height: 1; letter-spacing: -0.01em; cursor: default; user-select: none; -webkit-tap-highlight-color: transparent; position: relative; }
.ah-one { display: inline-block; white-space: nowrap; }
.ah-one i { display: inline-block; font-style: normal; position: relative; will-change: transform; }
/* the O's ball: a solid dot that covers the shrunken O */
.ah-one i:first-child::after { content: ''; position: absolute; left: var(--ball-x, 50%); top: var(--ball-y, 50%);
  width: var(--ball-d, 0px); height: var(--ball-d, 0px); transform: translate(-50%, -50%); border-radius: 50%;
  background: currentColor; opacity: 0; transition: opacity .1s ease-out; pointer-events: none; }
.ah-one i.is-ball::after { opacity: 1; transition-duration: .18s; }
.ah-base { display: inline-block; width: 0; height: 0; }
.ah-net { position: absolute; left: 0; top: 0; width: 0; height: 0; border-radius: 99px; background: currentColor;
  opacity: 0; transform-origin: 50% 100%; pointer-events: none; }
.ah-zone { position: absolute; left: 0; top: 0; width: 0; height: 0; }
.ah-sub { margin-top: 14px; font-size: 16px; color: var(--color-text-secondary); }
.ah-composer { margin-top: 30px; text-align: left; background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 18px;
  box-shadow: var(--shadow-md); padding: 14px 14px 10px; transition: border-color .15s, box-shadow .15s; }
.ah-composer:focus-within { border-color: var(--color-border-active); box-shadow: var(--shadow-lg); }
.ah-composer textarea { width: 100%; border: 0; outline: 0; resize: none; font: inherit; font-size: 15px; line-height: 1.5;
  color: var(--color-text-primary); background: transparent; padding: 2px 4px; }
.ah-composer textarea::placeholder { color: var(--color-text-faint); }
.ah-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
.ah-import { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: 6px; row-gap: 2px; max-width: 100%; margin-top: 14px; padding: 7px 14px; border-radius: 999px; font-size: 13px; color: var(--color-text-muted); transition: background .15s, color .15s; }
.ah-import b { font-weight: 600; color: var(--color-text-primary); }
.ah-q, .ah-cta { white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }
.ah-import:hover { background: var(--color-bg-elevated); color: var(--color-text-secondary); }
/* "Figma" and "Canva": a gold-to-blue shine sweeps across them, one after the other */
.ah-brand { position: relative; display: inline-block; font-weight: 700; color: var(--color-text-primary);
  background: linear-gradient(100deg, var(--color-text-primary) 0%, var(--color-text-primary) 38%, #E3B16B 46%, #0A84FF 54%, var(--color-text-primary) 62%, var(--color-text-primary) 100%);
  background-size: 260% 100%; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
  animation: ah-shine 3.2s cubic-bezier(.45,0,.2,1) infinite; }
.ah-brand.b2 { animation-delay: .35s; }
.ah-brand::after { content: ''; position: absolute; left: 0; right: 0; bottom: -2px; height: 2px; border-radius: 2px;
  background: linear-gradient(90deg, #E3B16B, #0A84FF); transform: scaleX(0); transform-origin: left; transition: transform .35s cubic-bezier(.2,.8,.2,1); }
.ah-import:hover .ah-brand::after { transform: scaleX(1); }
.ah-import:hover .ah-brand.b2::after { transition-delay: .08s; }
.ah-arrow { animation: ah-nudge 3.2s ease-in-out infinite; }
.ah-import:hover .ah-arrow { animation-duration: 1s; }
@keyframes ah-shine { 0% { background-position: 100% 0; } 55%, 100% { background-position: 0% 0; } }
@keyframes ah-nudge { 0%, 60%, 100% { transform: translateX(0); } 70% { transform: translateX(4px); } 80% { transform: translateX(0); } 88% { transform: translateX(2px); } }
@media (prefers-reduced-motion: reduce) { .ah-brand, .ah-arrow { animation: none; } .ah-brand { -webkit-text-fill-color: currentColor; background: none; } }
.ah-tip { font-size: 11.5px; color: var(--color-text-faint); padding-left: 4px; }
.ah-right { display: flex; align-items: center; gap: 8px; }
.ah-send { width: 32px; height: 32px; border-radius: 50%; border: 0; display: grid; place-items: center; cursor: pointer;
  background: var(--color-text-primary); color: var(--color-bg-card); transition: transform .15s, background .15s; }
.ah-send:hover:not(:disabled) { transform: scale(1.06); background: #1A1612; }
.ah-send:disabled { background: var(--color-bg-overlay); color: var(--color-text-faint); cursor: default; }
.ah-chat { margin-top: 26px; display: flex; flex-direction: column; gap: 10px; text-align: left; }
.ah-msg { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.ah-msg.user { align-items: flex-end; }
.ah-bubble { max-width: 85%; padding: 9px 14px; border-radius: 16px; font-size: 14.5px; line-height: 1.45;
  background: var(--color-bg-elevated); color: var(--color-text-primary); }
.ah-msg.user .ah-bubble { background: var(--color-text-primary); color: var(--color-bg-card); }
.ah-sugs { display: flex; flex-wrap: wrap; gap: 6px; }
.ah-sugs button { font: inherit; font-size: 12.5px; padding: 6px 11px; border-radius: 999px; cursor: pointer;
  border: 1px solid var(--color-border); background: var(--color-bg-card); color: var(--color-text-primary); }
.ah-sugs button:hover { border-color: rgba(0,0,0,.25); }
.ah-typing { display: inline-flex; gap: 4px; padding: 12px 14px; }
.ah-opening { display: inline-flex; align-items: center; gap: 10px; font-weight: 600; }
.ah-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid #EADBC6; border-top-color: #C98B3E; animation: ahspin .8s linear infinite; }
@keyframes ahspin { to { transform: rotate(360deg); } }
.ah-typing span { width: 6px; height: 6px; border-radius: 50%; background: #AEAEB2; animation: ahdot 1s infinite; }
.ah-typing span:nth-child(2) { animation-delay: .15s; } .ah-typing span:nth-child(3) { animation-delay: .3s; }
@keyframes ahdot { 0%,80%,100% { opacity: .3; } 40% { opacity: 1; } }
@media (max-width: 860px) { .ah-title { font-size: 52px; } }
`;
