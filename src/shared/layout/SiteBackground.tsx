import { usePrefersReducedMotion } from '@/shared/hooks/usePrefersReducedMotion';
import { useIsLowEndDevice } from '@/shared/lib/deviceCapability';
import { useWinterTheme } from '@/shared/lib/winterTheme';
import { Suspense, lazy, useEffect, useState } from 'react';

const PixelBlast = lazy(() => import('./PixelBlast'));

export default function SiteBackground() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const isLowEndDevice = useIsLowEndDevice();
  const [winterMode] = useWinterTheme();
  const [ready, setReady] = useState(false);

  const showStaticPattern = prefersReducedMotion || isLowEndDevice;

  useEffect(() => {
    if (showStaticPattern) return;

    if (typeof window === 'undefined') return;

    let idleId: number | null = null;
    const deferMs = window.innerWidth < 768 ? 1400 : 800;
    const timeout = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(() => setReady(true), { timeout: 2000 });
      } else {
        setReady(true);
      }
    }, deferMs);

    return () => {
      window.clearTimeout(timeout);
      if (idleId !== null) {
        window.cancelIdleCallback?.(idleId);
      }
    };
  }, [showStaticPattern]);

  return (
    <>
      {showStaticPattern && (
        <div
          className="pointer-events-none fixed inset-0 z-0 bg-fixed opacity-[0.05]"
          style={{
            backgroundImage: "url('/pattern-dots.svg')",
            backgroundSize: '32px 32px',
          }}
          aria-hidden="true"
        />
      )}

      {!showStaticPattern && (
        <div className="fixed inset-0 z-0 opacity-30">
          <Suspense fallback={null}>
            {ready && (
              <PixelBlast
                variant="circle"
                pixelSize={6}
                color={winterMode ? '#b4befe' : '#cba6f7'}
                patternScale={3}
                patternDensity={1}
                pixelSizeJitter={0.4}
                enableRipples
                rippleSpeed={0.4}
                speed={0.5}
                edgeFade={0.35}
                transparent
                maxPixelRatio={1}
                maxFps={40}
              />
            )}
          </Suspense>
        </div>
      )}
    </>
  );
}
