const BULB_COLORS = ['#cba6f7', '#89dceb', '#f38ba8', '#a6e3a1', '#f9e2af'] as const;
const BULB_COUNT = 16;

export default function WinterGarland() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-3 -top-1 flex items-start justify-between px-2 sm:inset-x-6"
    >
      <div className="absolute inset-x-2 top-1 h-px bg-border/60" />
      {Array.from({ length: BULB_COUNT }, (_, index) => {
        const color = BULB_COLORS[index % BULB_COLORS.length];
        const delay = `${(index % 5) * 0.45}s`;
        return (
          <span
            key={`bulb-${index}-${color}`}
            className="winter-bulb relative mt-1 flex flex-col items-center"
            style={{ animationDelay: delay }}
          >
            <span className="h-1 w-0.5 bg-border/80" />
            <span
              className="size-1.5 rounded-[2px]"
              style={{
                backgroundColor: color,
                boxShadow: `0 0 8px ${color}`,
              }}
            />
          </span>
        );
      })}
    </div>
  );
}
