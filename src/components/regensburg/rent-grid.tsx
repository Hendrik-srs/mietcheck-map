import { CITIES } from "@/lib/cities";
import { REGENSBURG_GRID } from "@/lib/data/regensburg";
import { toSvgPoint } from "@/lib/geo-projection";
import { PAID_RENT_DOMAIN, rentGradientCss } from "@/lib/rent-color";
import { buildGridLayers, cellSize } from "@/lib/rent-grid";
import type { ShapeSet } from "@/lib/svg-shapes";
import { GridInspector } from "./grid-inspector";

const LANDMARKS = [
  { name: "Altstadt", lon: 12.0981, lat: 49.0195 },
  { name: "Universität", lon: 12.0957, lat: 48.9986 },
  { name: "Burgweinting", lon: 12.1443, lat: 48.9925 },
];
const CATHEDRAL = LANDMARKS[0];

/**
 * Regensburg in 100 m squares: one per census cell with rented flats,
 * coloured by what tenants there pay. Server-rendered; the squares appear
 * from the old town outwards with plain CSS, so the picture needs no
 * JavaScript. Reading single cells is added on top by <GridInspector>.
 */
export function RentGrid({
  shapes,
  interactive = false,
}: {
  shapes: ShapeSet;
  interactive?: boolean;
}) {
  const { frame } = shapes;
  const { origin, cells } = REGENSBURG_GRID;
  const layers = buildGridLayers(frame, origin, cells, CATHEDRAL);
  // A hair under full size leaves a grid line between neighbours.
  const size = cellSize(frame, CITIES.regensburg.center.lat) * 0.88;

  return (
    <figure>
      <div className="relative">
        <svg
          viewBox={`0 0 ${shapes.width} ${shapes.height.toFixed(1)}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Karte von Regensburg aus ${cells.length.toLocaleString("de-DE")} Quadraten von 100 mal 100 Metern, eingefärbt nach der gezahlten Nettokaltmiete. Am höchsten sind die Mieten in der Altstadt.`}
        >
          <g className="fill-foreground/[0.035] stroke-foreground/20" strokeWidth={0.8}>
            {shapes.shapes.map((s) => (
              <path key={s.id} d={s.d} fillRule="evenodd" />
            ))}
          </g>
          <g fill="none" strokeLinecap="square" strokeWidth={size / 2}>
            {layers.map((layer) => (
              <path
                key={layer.key}
                d={layer.d}
                stroke={layer.color}
                strokeWidth={size}
                className="animate-cell-in"
                style={{ animationDelay: `${150 + layer.ring * 110}ms` }}
              />
            ))}
          </g>
          <g className="pointer-events-none">
            {LANDMARKS.map((place) => {
              const [x, y] = toSvgPoint(frame, place.lon, place.lat);
              return (
                <text
                  key={place.name}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-foreground stroke-card text-[13px] font-semibold"
                  strokeWidth={4}
                  paintOrder="stroke"
                  strokeLinejoin="round"
                >
                  {place.name}
                </text>
              );
            })}
          </g>
        </svg>
        {interactive && <GridInspector frame={frame} size={size} />}
      </div>
      <figcaption className="mt-5">
        <div
          className="h-2 rounded-full"
          style={{ background: rentGradientCss() }}
          aria-hidden
        />
        <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
          <span>{PAID_RENT_DOMAIN.min} €</span>
          <span>gezahlte Miete 2022, € / m² nettokalt</span>
          <span>{PAID_RENT_DOMAIN.max} €</span>
        </div>
      </figcaption>
    </figure>
  );
}
