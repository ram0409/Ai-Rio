'use client';

/** A rippling sphere of dots. It moves more while Rio is listening, thinking or speaking. */
import { useEffect, useRef } from 'react';

export type RioPhase = 'listening' | 'thinking' | 'speaking' | 'answer';

const MOTION: Record<RioPhase, { ripple: number; speed: number }> = {
  listening: { ripple: 0.07, speed: 1.6 },
  thinking: { ripple: 0.045, speed: 3.2 },
  speaking: { ripple: 0.095, speed: 2.4 },
  answer: { ripple: 0.03, speed: 0.8 },
};

const RINGS = 58;
const PER_RING = 110;

export function RioSphere({ phase, className }: { phase: RioPhase; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(MOTION[phase]);
  target.current = MOTION[phase];

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext('2d')!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let { ripple, speed } = target.current;
    let time = 0;
    let previous = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      const seconds = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      // Ease between phases so the shape never jumps.
      ripple += (target.current.ripple - ripple) * 0.06;
      speed += (target.current.speed - speed) * 0.06;
      time += seconds * speed;

      const size = element.clientWidth;
      const scale = Math.min(2, window.devicePixelRatio || 1);
      if (element.width !== Math.round(size * scale)) element.width = element.height = Math.round(size * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, size, size);
      context.globalCompositeOperation = 'lighter';

      const radius = size * 0.39;
      for (let i = 1; i < RINGS; i++) {
        const latitude = (i / RINGS) * Math.PI;
        const ringRadius = Math.sin(latitude);
        const y = -Math.cos(latitude); // canvas y grows downward
        // Pink at the top, through violet, to blue at the bottom.
        const hue = 320 - (i / RINGS) * 85;
        for (let j = 0; j < PER_RING; j++) {
          const longitude = (j / PER_RING) * Math.PI * 2 + time * 0.12;
          const x = ringRadius * Math.cos(longitude);
          const z = ringRadius * Math.sin(longitude);
          const wave = Math.sin(x * 5 + time) * Math.sin(y * 6 - time * 0.8) + Math.sin(z * 4 + y * 3 + time * 1.3) * 0.6;
          const reach = radius * (1 + wave * ripple);
          const depth = (z + 1) / 2;
          // The rim glows and the middle stays dim, so text over it is readable.
          const rim = Math.min(1, Math.hypot(x, y));
          context.fillStyle = `hsla(${hue}, 95%, 68%, ${(0.22 + 0.78 * rim ** 2.5) * (0.55 + 0.45 * depth)})`;
          const dot = 1.2 + depth * 1.6;
          context.fillRect(size / 2 + x * reach, size / 2 + y * reach, dot, dot);
        }
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvas} className={className} aria-hidden />;
}
