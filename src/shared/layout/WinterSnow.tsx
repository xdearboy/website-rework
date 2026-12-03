import { usePrefersReducedMotion } from '@/shared/hooks/usePrefersReducedMotion';
import { isLowEndDevice } from '@/shared/lib/deviceCapability';
import { useEffect, useRef } from 'react';

interface Flake {
  x: number;
  y: number;
  size: number;
  speedY: number;
  driftX: number;
  phase: number;
  opacity: number;
  color: string;
}

const FLAKE_COUNT = 38;
const FRAME_INTERVAL_MS = 1000 / 30;
const FLAKE_COLORS = ['#cdd6f4', '#89dceb', '#b4befe'] as const;

export default function WinterSnow() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (prefersReducedMotion || isLowEndDevice()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const flakes: Flake[] = Array.from({ length: FLAKE_COUNT }, (_, index) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: index % 4 === 0 ? 3 : 2,
      speedY: 16 + Math.random() * 24,
      driftX: 6 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.25 + Math.random() * 0.45,
      color: FLAKE_COLORS[index % FLAKE_COLORS.length],
    }));

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const elapsed = now - lastTime;
      if (elapsed < FRAME_INTERVAL_MS) return;
      lastTime = now;

      const dt = Math.min(elapsed / 1000, 0.1);
      ctx.clearRect(0, 0, width, height);

      for (const flake of flakes) {
        flake.y += flake.speedY * dt;
        flake.phase += dt * 1.1;
        flake.x += Math.sin(flake.phase) * flake.driftX * dt;

        if (flake.y > height + 4) {
          flake.y = -4;
          flake.x = Math.random() * width;
        }
        if (flake.x > width + 4) flake.x = -4;
        if (flake.x < -4) flake.x = width + 4;

        ctx.globalAlpha = flake.opacity;
        ctx.fillStyle = flake.color;
        ctx.fillRect(Math.round(flake.x), Math.round(flake.y), flake.size, flake.size);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion || isLowEndDevice()) return null;

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-10 opacity-75" />;
}
