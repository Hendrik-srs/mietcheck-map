import type { FeatureCollection, Geometry } from "geojson";

import { CITIES } from "@/lib/cities";
import germanyStates from "@/lib/data/germany-states.json";
import { project, ringsOf } from "@/lib/geo-projection";
import { rentToColor } from "@/lib/rent-color";
import { BERLIN_STATE_ID, GERMANY_VIEW } from "./map-view";

/** Pixels per degree of longitude at MapLibre's opening zoom (512 px tiles). */
const SCALE = (512 * 2 ** GERMANY_VIEW.zoom) / 360;
const [CX, CY] = project(...GERMANY_VIEW.center);

function place(lon: number, lat: number): [number, number] {
  const [x, y] = project(lon, lat);
  return [(x - CX) * SCALE, (y - CY) * SCALE];
}

function outline(geometry: Geometry): string {
  return ringsOf(geometry)
    .map((ring) => `M${ring.map(([lon, lat]) => place(lon, lat).map((v) => v.toFixed(0)).join(" ")).join("L")}Z`)
    .join("");
}

/**
 * The first frame of /karte, drawn on the server: Germany at the size and
 * position MapLibre will use, with a headline over it. It is on screen
 * before the map library has even started loading. Decorative for screen
 * readers; the page's heading lives next to the map.
 */
export function MapPoster({ berlinMean }: { berlinMean: number | null }) {
  const states = germanyStates as FeatureCollection<Geometry, { id: string }>;
  const { lon, lat } = CITIES.regensburg.center;
  const [rx, ry] = place(lon, lat);

  return (
    <div className="relative size-full overflow-hidden bg-[#f2f3f0] dark:bg-[#0c0c0c]">
      <svg
        className="absolute top-1/2 left-1/2 overflow-visible"
        width={1}
        height={1}
        aria-hidden
      >
        {states.features.map((f) => {
          const isBerlin = f.properties.id === BERLIN_STATE_ID;
          return (
            <path
              key={f.properties.id}
              d={outline(f.geometry)}
              className={
                isBerlin
                  ? "stroke-[#334155]/55 dark:stroke-[#e9e4d8]/50"
                  : "fill-[#a8b1c2]/30 stroke-[#334155]/55 dark:fill-[#3b4256]/40 dark:stroke-[#e9e4d8]/50"
              }
              style={isBerlin ? { fill: rentToColor(berlinMean) } : undefined}
              strokeWidth={0.8}
            />
          );
        })}
        <circle
          cx={rx}
          cy={ry}
          r={8}
          className="fill-[#d94f1e] stroke-white dark:fill-[#f08a4b] dark:stroke-[#121520]"
          strokeWidth={2.5}
        />
      </svg>
      {/* Above the country on phones, beside it where there is room. Gone as
          soon as the map takes over: half-faded text is unreadable, and a
          machine without a graphics card gets stuck halfway for seconds. */}
      <div className="in-data-leaving:invisible absolute inset-x-0 top-16 px-4 text-center lg:inset-x-auto lg:top-1/2 lg:left-[6%] lg:w-80 lg:-translate-y-1/2 lg:px-0 lg:text-left">
        <p className="font-display text-3xl text-balance sm:text-4xl lg:text-6xl">
          Was Wohnen kostet, Bezirk für Bezirk.
        </p>
        <p className="mt-5 hidden text-muted-foreground lg:block">
          Berlin und Regensburg, aus amtlichen Daten.
        </p>
      </div>
    </div>
  );
}
