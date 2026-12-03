export default function PixelSantaHat({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 12" aria-hidden="true" className={className} shapeRendering="crispEdges">
      {/* red hat body */}
      <rect x="6" y="1" width="5" height="2" fill="#f38ba8" />
      <rect x="4" y="3" width="8" height="2" fill="#f38ba8" />
      <rect x="3" y="5" width="9" height="3" fill="#e64553" />
      {/* white pom-pom */}
      <rect x="11" y="2" width="3" height="3" fill="#cdd6f4" />
      {/* white trim */}
      <rect x="1" y="8" width="12" height="3" fill="#cdd6f4" />
    </svg>
  );
}
