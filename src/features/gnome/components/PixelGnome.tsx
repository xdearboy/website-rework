export type GnomePose =
  | 'idle'
  | 'walk'
  | 'build'
  | 'climb'
  | 'sit'
  | 'wave'
  | 'dance'
  | 'coffee'
  | 'sleep'
  | 'love';

interface PixelGnomeProps {
  className?: string;
  pose?: GnomePose;
  frame?: 0 | 1;
  facing?: 'left' | 'right';
}

interface PixelLadderProps {
  height: number;
  progress: number;
  fading?: boolean;
}

export function PixelLadder({ height, progress, fading = false }: PixelLadderProps) {
  const safeHeight = Math.max(24, Math.round(height));
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const rungs = Array.from(
    { length: Math.max(2, Math.floor((safeHeight - 6) / 10)) },
    (_, index) => 6 + index * 10
  );

  return (
    <div
      className="pointer-events-none origin-bottom overflow-hidden transition-[transform,opacity] duration-300 ease-out"
      style={{
        height: safeHeight,
        transform: `scaleY(${clampedProgress})`,
        opacity: fading ? 0 : 1,
      }}
    >
      <svg
        width="20"
        height={safeHeight}
        viewBox={`0 0 10 ${safeHeight}`}
        shapeRendering="crispEdges"
        className="drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)]"
        aria-hidden="true"
      >
        <rect x="1" y="0" width="2" height={safeHeight} fill="#fab387" />
        <rect x="7" y="0" width="2" height={safeHeight} fill="#f9e2af" />
        {rungs.map((y) => (
          <rect key={y} x="2" y={y} width="6" height="2" fill="#e5c890" />
        ))}
      </svg>
    </div>
  );
}

export default function PixelGnome({
  className = 'h-10 w-9',
  pose = 'idle',
  frame = 0,
  facing = 'right',
}: PixelGnomeProps) {
  const isDancing = pose === 'dance';
  const isLoving = pose === 'love';
  const bobY =
    pose === 'walk' && frame === 1
      ? -1
      : pose === 'build' && frame === 1
        ? -1
        : isDancing || isLoving
          ? frame === 0
            ? -2
            : 0
          : 0;
  const shiftX = isDancing ? (frame === 0 ? -1 : 1) : 0;
  const flip = isDancing ? (frame === 0 ? 1 : -1) : facing === 'left' ? -1 : 1;
  const blinking =
    pose === 'sleep' || ((pose === 'idle' || pose === 'sit' || pose === 'coffee') && frame === 1);
  const seated = pose === 'sit' || pose === 'coffee' || pose === 'sleep';

  return (
    <svg
      viewBox="0 0 16 18"
      shapeRendering="crispEdges"
      className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]`}
      style={{
        transform: `translate(${shiftX}px, ${bobY}px) scaleX(${flip})`,
      }}
      aria-hidden="true"
    >
      {/* ambient pixel FX for dance / love / sleep / cocoa */}
      {pose === 'love' && (
        <>
          <rect x="11" y={frame === 0 ? 1 : 0} width="1" height="1" fill="#f38ba8" />
          <rect x="13" y={frame === 0 ? 1 : 0} width="1" height="1" fill="#f38ba8" />
          <rect x="11" y={frame === 0 ? 2 : 1} width="3" height="1" fill="#f38ba8" />
          <rect x="12" y={frame === 0 ? 3 : 2} width="1" height="1" fill="#f38ba8" />
          <rect x="5" y="8" width="1" height="1" fill="#f38ba8" opacity="0.85" />
          <rect x="10" y="8" width="1" height="1" fill="#f38ba8" opacity="0.85" />
        </>
      )}
      {pose === 'dance' && (
        <>
          <rect x="1" y={frame === 0 ? 1 : 2} width="2" height="2" fill="#cba6f7" />
          <rect x="13" y={frame === 0 ? 2 : 0} width="2" height="2" fill="#f9e2af" />
        </>
      )}
      {pose === 'sleep' && (
        <>
          <rect x="11" y={frame === 0 ? 2 : 1} width="2" height="1" fill="#89dceb" />
          <rect x="13" y={frame === 0 ? 1 : 0} width="2" height="1" fill="#b4befe" />
        </>
      )}
      {pose === 'coffee' && (
        <>
          <rect x="14" y={frame === 0 ? 9 : 8} width="1" height="1" fill="#cdd6f4" opacity="0.8" />
          <rect x="13" y="11" width="3" height="3" fill="#fab387" />
          <rect x="14" y="11" width="1" height="1" fill="#45475a" />
        </>
      )}

      {/* pom-pom */}
      <rect x="6" y="0" width="2" height="2" fill="#cdd6f4" />
      {/* red pointed hat */}
      <rect x="6" y="2" width="3" height="1" fill="#f38ba8" />
      <rect x="5" y="3" width="5" height="1" fill="#f38ba8" />
      <rect x="4" y="4" width="7" height="1" fill="#eba0ac" />
      <rect x="4" y="5" width="8" height="1" fill="#f38ba8" />
      {/* fur hat brim */}
      <rect x="3" y="6" width="10" height="1" fill="#cdd6f4" />

      {/* face + eyes (with cozy blink / sleep) + rosy nose */}
      <rect x="4" y="7" width="8" height="2" fill="#f5e0dc" />
      {pose !== 'climb' && (
        <>
          <rect x="6" y="7" width="1" height="1" fill={blinking ? '#7f849c' : '#1e1e2e'} />
          <rect x="9" y="7" width="1" height="1" fill={blinking ? '#7f849c' : '#1e1e2e'} />
          <rect x="7" y="8" width="2" height="1" fill="#eba0ac" />
        </>
      )}

      {/* beard */}
      {pose !== 'climb' ? (
        <>
          <rect x="4" y="9" width="8" height="1" fill="#cdd6f4" />
          <rect x="5" y="10" width="6" height="1" fill="#bac2de" />
          <rect x="6" y="11" width="4" height="1" fill="#cdd6f4" />
        </>
      ) : (
        <rect x="4" y="7" width="8" height="3" fill="#f38ba8" />
      )}

      {/* scarf & winter coat */}
      <rect x="4" y="11" width="2" height="1" fill="#cba6f7" />
      <rect x="10" y="11" width="2" height="1" fill="#cba6f7" />
      <rect x="3" y="12" width="10" height="3" fill="#a6e3a1" />
      <rect x="6" y="12" width="4" height="2" fill="#94e2d5" />
      <rect x="7" y="12" width="2" height="3" fill="#cba6f7" />

      {/* arms by pose */}
      {pose === 'wave' && (
        <>
          <rect x="2" y="13" width="1" height="2" fill="#f5e0dc" />
          <rect x="13" y={frame === 0 ? 8 : 10} width="2" height="2" fill="#f5e0dc" />
        </>
      )}
      {pose === 'dance' && (
        <>
          <rect x="1" y={frame === 0 ? 9 : 12} width="2" height="2" fill="#f5e0dc" />
          <rect x="13" y={frame === 0 ? 12 : 9} width="2" height="2" fill="#f5e0dc" />
        </>
      )}
      {pose === 'build' && (
        <>
          <rect x="2" y={frame === 0 ? 11 : 13} width="1" height="2" fill="#f5e0dc" />
          <rect x="13" y={frame === 0 ? 10 : 12} width="2" height="2" fill="#f5e0dc" />
          <rect x="14" y={frame === 0 ? 8 : 11} width="2" height="2" fill="#f9e2af" />
        </>
      )}
      {pose === 'climb' && (
        <>
          <rect x="2" y={frame === 0 ? 9 : 12} width="1" height="2" fill="#f5e0dc" />
          <rect x="13" y={frame === 0 ? 12 : 9} width="1" height="2" fill="#f5e0dc" />
        </>
      )}
      {pose !== 'wave' && pose !== 'dance' && pose !== 'climb' && pose !== 'build' && (
        <>
          <rect x="2" y="13" width="1" height="2" fill="#f5e0dc" />
          <rect x="13" y={pose === 'coffee' ? 12 : 13} width="1" height="2" fill="#f5e0dc" />
        </>
      )}

      {/* legs/boots by pose */}
      {(pose === 'walk' || pose === 'dance') && (
        <>
          <rect x="4" y={frame === 0 ? 15 : 16} width="3" height="2" fill="#fab387" />
          <rect x="9" y={frame === 0 ? 16 : 15} width="3" height="2" fill="#313244" />
        </>
      )}
      {pose === 'climb' && (
        <>
          <rect x="4" y={frame === 0 ? 14 : 16} width="3" height="2" fill="#fab387" />
          <rect x="9" y={frame === 0 ? 16 : 14} width="3" height="2" fill="#fab387" />
        </>
      )}
      {seated && (
        <>
          <rect x="4" y="15" width="3" height="1" fill="#313244" />
          <rect x="9" y="15" width="3" height="1" fill="#313244" />
          <rect x="3" y="16" width="3" height="2" fill="#fab387" />
          <rect x="10" y="16" width="3" height="2" fill="#fab387" />
        </>
      )}
      {(pose === 'idle' || pose === 'wave' || pose === 'build' || pose === 'love') && (
        <>
          <rect x="4" y="15" width="3" height="2" fill="#fab387" />
          <rect x="9" y="15" width="3" height="2" fill="#fab387" />
        </>
      )}
    </svg>
  );
}
