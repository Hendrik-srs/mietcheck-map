import type { GermanyLocator as Locator } from "@/lib/svg-shapes";

/**
 * Cartographic locator inset: where on the national map the main map sits,
 * plus the cities that come next. Server-rendered, no client JS.
 */
export function GermanyLocator({ locator }: { locator: Locator }) {
  return (
    <svg
      viewBox={`0 0 ${locator.width} ${locator.height.toFixed(0)}`}
      className="h-auto w-full"
      role="img"
      aria-label="Berlin und Regensburg in Deutschland; Hamburg, München und Köln geplant"
    >
      {locator.states.map((s) => (
        <path
          key={s.id}
          d={s.d}
          className="fill-foreground/[0.07] stroke-foreground/25"
          strokeWidth={0.8}
          strokeLinejoin="round"
        />
      ))}
      {locator.cities.map((c) =>
        c.live ? (
          <g key={c.id}>
            <circle cx={c.x} cy={c.y} r={20} className="fill-ember/30" />
            <circle cx={c.x} cy={c.y} r={10} className="fill-ember stroke-card" strokeWidth={3} />
          </g>
        ) : (
          <circle
            key={c.id}
            cx={c.x}
            cy={c.y}
            r={7}
            className="fill-card stroke-foreground/50"
            strokeWidth={2.5}
          />
        ),
      )}
    </svg>
  );
}
