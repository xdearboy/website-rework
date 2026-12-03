import { usePrefersReducedMotion } from '@/shared/hooks/usePrefersReducedMotion';
import ModalPortal from '@/shared/ui/ModalPortal';
import { useEffect, useRef } from 'react';

interface BurstOrigin {
  x: number;
  y: number;
}

interface SnowBurstProps {
  burstKey: number;
  origin?: BurstOrigin | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
}

const BURST_COLORS = ['#89dceb', '#cba6f7', '#f38ba8', '#f9e2af', '#a6e3a1', '#cdd6f4'] as const;

export default function SnowBurst({ burstKey, origin = null }: SnowBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const originRef = useRef<BurstOrigin | null>(origin);
  originRef.current = origin;
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (burstKey === 0 || prefersReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const originX = originRef.current?.x ?? width / 2;
    const originY = originRef.current?.y ?? height / 2;
    const particles: Particle[] = Array.from({ length: 44 }, (_, index) => {
      const angle = (Math.PI * 2 * index) / 44 + (Math.random() - 0.5) * 0.25;
      const speed = 120 + Math.random() * 260;
      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        size: index % 3 === 0 ? 5 : 4,
        alpha: 1,
        color: BURST_COLORS[index % BURST_COLORS.length],
      };
    });

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      ctx.clearRect(0, 0, width, height);

      let alive = false;
      for (const p of particles) {
        p.vy += 320 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha -= dt * 0.9;

        if (p.alpha > 0.02) {
          alive = true;
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        }
      }

      if (alive) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [burstKey, prefersReducedMotion]);

  if (burstKey === 0 || prefersReducedMotion) return null;

  return (
    <ModalPortal>
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-[60]" />
    </ModalPortal>
  );
}
