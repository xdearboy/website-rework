export default function PixelTree({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 14" aria-hidden="true" className={className} shapeRendering="crispEdges">
      {/* star */}
      <rect x="5" y="0" width="2" height="2" fill="#f9e2af" />
      {/* top layer */}
      <rect x="5" y="2" width="2" height="1" fill="#a6e3a1" />
      <rect x="4" y="3" width="4" height="1" fill="#a6e3a1" />
      <rect x="3" y="4" width="6" height="1" fill="#a6e3a1" />
      <rect x="4" y="4" width="1" height="1" fill="#f38ba8" />
      {/* mid layer */}
      <rect x="3" y="5" width="6" height="1" fill="#94e2d5" />
      <rect x="2" y="6" width="8" height="1" fill="#a6e3a1" />
      <rect x="7" y="6" width="1" height="1" fill="#cba6f7" />
      <rect x="1" y="7" width="10" height="1" fill="#a6e3a1" />
      <rect x="3" y="7" width="1" height="1" fill="#f9e2af" />
      {/* bottom layer */}
      <rect x="2" y="8" width="8" height="1" fill="#94e2d5" />
      <rect x="1" y="9" width="10" height="1" fill="#a6e3a1" />
      <rect x="8" y="9" width="1" height="1" fill="#f38ba8" />
      <rect x="0" y="10" width="12" height="1" fill="#a6e3a1" />
      <rect x="2" y="10" width="1" height="1" fill="#89dceb" />
      <rect x="5" y="10" width="1" height="1" fill="#cba6f7" />
      {/* trunk */}
      <rect x="5" y="11" width="2" height="3" fill="#fab387" />
    </svg>
  );
}
