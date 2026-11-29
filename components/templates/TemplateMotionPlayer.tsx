'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import type { Project, Layer, TextLayer, ImageLayer, ShapeLayer, ParticleLayer } from '@/types/project';
import { layerFrame, frameStyle, cameraAt } from '@/lib/engine/animate';

interface TemplateMotionPlayerProps {
  project: Project;
  autoplayOnHover?: boolean;
  /** Start playing from 0 as soon as it mounts (full-screen preview). */
  autoPlay?: boolean;
  loop?: boolean;
  initialTime?: number;
  className?: string;
  onSelect?: () => void;
}

export function TemplateMotionPlayer({
  project,
  autoplayOnHover = true,
  autoPlay = false,
  loop = true,
  initialTime,
  className = '',
  onSelect,
}: TemplateMotionPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const animFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  // Default display frame: 1200ms where logo & tagline are fully revealed
  const defaultPeakTime = autoPlay ? 0 : initialTime !== undefined ? initialTime : Math.round(project.duration * 0.7) /* after the intro transition, before the exit */;
  const [currentTime, setCurrentTime] = useState<number>(defaultPeakTime);
  const [isPlaying, setIsPlaying] = useState<boolean>(autoPlay);
  const [scale, setScale] = useState<number>(0.26);
  // Interactive parallax: pointer position over the card in [-1, 1].
  const [pointer, setPointer] = useState<{ x: number; y: number } | undefined>(undefined);
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPointer({ x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 });
  };

  const playheadRef = useRef<number>(defaultPeakTime);
  // Keep the ref in step with the playhead after each render (never during render).
  useEffect(() => { playheadRef.current = currentTime; }, [currentTime]);

  // Responsive scale computation to fit smartphone card container
  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width > 0 && project.canvas?.width > 0) {
        setScale(rect.width / project.canvas.width);
      }
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener('resize', updateScale);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [project.canvas.width]);

  // Animation loop
  useEffect(() => {
    if (!isPlaying) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      startTimeRef.current = null;
      return;
    }

    const animate = (timestamp: number) => {
      if (!startTimeRef.current) {
        startTimeRef.current = timestamp - playheadRef.current;
      }
      let elapsed = timestamp - startTimeRef.current;

      if (elapsed >= project.duration) {
        if (loop) {
          startTimeRef.current = timestamp;
          elapsed = 0;
        } else {
          setCurrentTime(project.duration);
          setIsPlaying(false);
          startTimeRef.current = null;
          return;
        }
      }

      setCurrentTime(elapsed);
      animFrameRef.current = requestAnimationFrame(animate);
    };

    animFrameRef.current = requestAnimationFrame(animate);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isPlaying, loop, project.duration]);

  // Touch screens have no hover: autoplay cards while they are on screen, pause when scrolled away.
  useEffect(() => {
    const el = containerRef.current;
    if (!autoplayOnHover || !el || typeof IntersectionObserver === 'undefined') return;
    if (!window.matchMedia('(hover: none)').matches) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        startTimeRef.current = null;
        setIsPlaying(true);
      } else {
        setIsPlaying(false);
      }
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [autoplayOnHover]);

  const handleMouseEnter = () => {
    if (autoplayOnHover) {
      setCurrentTime(0);
      playheadRef.current = 0;
      startTimeRef.current = null;
      setIsPlaying(true);
    }
  };

  const handleMouseLeave = () => {
    setPointer(undefined);
    if (autoplayOnHover) {
      setIsPlaying(false);
      setCurrentTime(defaultPeakTime);
      playheadRef.current = defaultPeakTime;
    }
  };

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (currentTime >= project.duration - 50) {
        setCurrentTime(0);
        playheadRef.current = 0;
        startTimeRef.current = null;
      }
      setIsPlaying(true);
    }
  };

  // Shared engine: identical motion in gallery, editor and exports.
  const getLayerStyle = useCallback((layer: Layer) => {
    const f = layerFrame(layer, currentTime, pointer);
    return { _visible: f.visible, chars: f.chars, ...frameStyle(f, scale) };
  }, [currentTime, scale, pointer]);

  const renderBackground = () => {
    const bg = project.background;
    if (bg.type === 'solid') return { background: bg.color };
    if (bg.type === 'gradient') {
      if (bg.direction === 'radial') {
        const stops = bg.stops.map(s => `${s.color} ${s.position}%`).join(', ');
        return { background: `radial-gradient(circle, ${stops})` };
      }
      const cssDir = bg.direction === 'to-bottom' ? 'to bottom' :
        bg.direction === 'to-right' ? 'to right' : 'to top right';
      const stops = bg.stops.map(s => `${s.color} ${s.position}%`).join(', ');
      return { background: `linear-gradient(${cssDir}, ${stops})` };
    }
    return { background: '#FFFFFF' };
  };

  const renderLayer = (layer: Layer) => {
    const style = getLayerStyle(layer);
    if (!style._visible) return null;

    const baseStyle: React.CSSProperties = {
      position: 'absolute',
      left: layer.position.x * scale,
      top: layer.position.y * scale,
      transform: style.transform,
      opacity: style.opacity,
      filter: style.filter,
      clipPath: style.clipPath,
      pointerEvents: 'none',
      userSelect: 'none',
    };

    if (layer.type === 'text') {
      const tl = layer as TextLayer;
      return (
        <div
          key={layer.id}
          style={{
            ...baseStyle,
            fontFamily: tl.props.fontFamily,
            fontSize: tl.props.fontSize * scale,
            fontWeight: tl.props.fontWeight,
            color: tl.props.color,
            textAlign: tl.props.align,
            letterSpacing: tl.props.letterSpacing ? `${tl.props.letterSpacing}em` : undefined,
            textShadow: tl.props.textShadow,
            whiteSpace: 'nowrap',
          }}
        >
          {style.chars < 1 ? tl.props.content.slice(0, Math.ceil(tl.props.content.length * style.chars)) : tl.props.content}
        </div>
      );
    }

    if (layer.type === 'image') {
      const il = layer as ImageLayer;
      const w = (layer.size?.width || 180) * scale;
      const h = (layer.size?.height || 180) * scale;
      return (
        <div key={layer.id} style={{ ...baseStyle, width: w, height: h }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={il.props.src}
            alt={il.props.alt || layer.name}
            style={{ width: '100%', height: '100%', objectFit: il.props.objectFit || 'contain' }}
          />
        </div>
      );
    }

    if (layer.type === 'shape') {
      const sl = layer as ShapeLayer;
      const w = (layer.size?.width || 100) * scale;
      const h = (layer.size?.height || 100) * scale;
      return (
        <div
          key={layer.id}
          style={{
            ...baseStyle,
            width: w,
            height: h,
            background: sl.props.variant === 'line' ? undefined : sl.props.fill,
            borderRadius: sl.props.variant === 'circle' ? '50%' :
              sl.props.variant === 'rect' && sl.props.borderRadius ? sl.props.borderRadius * scale : undefined,
            border: sl.props.stroke ? `${Math.max(1, (sl.props.strokeWidth || 1) * scale)}px solid ${sl.props.stroke}` : undefined,
          }}
        />
      );
    }

    if (layer.type === 'particle') {
      const pl = layer as ParticleLayer;
      const w = (layer.size?.width || project.canvas.width) * scale;
      const h = (layer.size?.height || project.canvas.height) * scale;
      // Deterministic pseudo-random placement (same on server and client), gentle drift over time.
      // Integer hash (exact on every JS engine, unlike Math.sin) so SSR and hydration agree.
      const rand = (n: number) => {
        let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
        h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
      };
      const r2 = (v: number) => Math.round(v * 100) / 100;
      const drift = currentTime * 0.00004 * (pl.props.speed || 0.4);
      return (
        <div key={layer.id} style={{ ...baseStyle, width: w, height: h }}>
          {Array.from({ length: Math.min(pl.props.count, 30) }, (_, i) => {
            const size = Math.max(1, pl.props.size * scale * (0.5 + rand(i + 1) * 0.8));
            const y = ((rand(i + 101) - drift * (0.5 + rand(i + 7)) + 1) % 1) * 100;
            return (
              <div
                key={i}
                style={{
                  position: 'absolute', left: `${r2(rand(i + 51) * 100)}%`, top: `${r2(y)}%`,
                  width: r2(size), height: r2(size), borderRadius: '50%', background: pl.props.color,
                  opacity: r2(0.35 + rand(i + 201) * 0.6),
                }}
              />
            );
          })}
        </div>
      );
    }

    return null;
  };

  const sortedLayers = [...project.layers].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onPointerMove={handlePointerMove}
      onClick={onSelect || togglePlay}
      className={`phone-splash-frame ${className}`}
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '9 / 16',
        borderRadius: 24,
        overflow: 'hidden',
        cursor: 'pointer',
        boxShadow: '0 8px 30px rgba(0,0,0,0.18), 0 1px 3px rgba(0,0,0,0.08)',
        border: '1px solid rgba(255,255,255,0.15)',
        background: '#FFFFFF',
      }}
    >
      {/* Smartphone Speaker Ear-Piece Slit */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 50,
          height: 4,
          borderRadius: 3,
          background: 'rgba(0,0,0,0.12)',
          zIndex: 20,
          pointerEvents: 'none',
        }}
      />

      {/* Actual Splash Screen Canvas Content */}
      <div
        style={{
          width: project.canvas.width * scale,
          height: project.canvas.height * scale,
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          overflow: 'hidden',
          ...renderBackground(),
        }}
      >
        {(() => {
          // Whole-scene camera zoom (zoom-in / zoom-out intros).
          const cam = cameraAt(project, currentTime);
          return (
            <div style={{ position: 'absolute', inset: 0, transformOrigin: `${cam.x * scale}px ${cam.y * scale}px`, transform: cam.zoom === 1 ? undefined : `scale(${cam.zoom})` }}>
              {sortedLayers.map(layer => (layer.visible === false ? null : renderLayer(layer)))}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
