import type { FeatureCollection, Geometry } from "geojson";

import type { DistrictsOverview } from "@/lib/data/overview";
import {
  boundsOf,
  dropSliverParts,
  frameFor,
  labelAnchor,
  toPath,
  toSvgPoint,
  type Frame,
} from "@/lib/geo-projection";
import { CITIES as COVERED } from "@/lib/cities";
import { bezirkSlugForName } from "@/lib/slugs";

/**
 * Pre-projected SVG shapes for the hand-drawn maps.
 *
 * Projection happens on the server: the client components only receive
 * finished path strings, so neither the GeoJSON nor the projection code
 * ships to the browser. For Berlin that is ~25 KB of markup instead of a
 * map library and a 1.2 MB geometry payload.
 */

export interface DistrictShape {
  id: string;
  name: string;
  slug: string | null;
  d: string;
  labelX: number;
  labelY: number;
}

export interface ShapeSet {
  width: number;
  height: number;
  shapes: DistrictShape[];
  /** For drawing further layers into the same picture. */
  frame: Frame;
}

export function buildDistrictShapes(overview: DistrictsOverview, width = 600): ShapeSet {
  const features = overview.features ?? [];
  if (features.length === 0) {
    const bounds = { minX: 0, minY: 0, maxX: 1, maxY: 0.75 };
    return { width, height: width * 0.75, shapes: [], frame: frameFor(bounds, width) };
  }

  const geometries = features.map((f) => dropSliverParts(f.geometry));
  const frame = frameFor(boundsOf(geometries), width);

  return {
    width,
    height: frame.height,
    frame,
    shapes: features.map((feature, i) => {
      const [labelX, labelY] = labelAnchor(frame, geometries[i]);
      return {
        id: String(feature.properties.id),
        name: feature.properties.name,
        slug: bezirkSlugForName(feature.properties.name),
        d: toPath(frame, geometries[i]),
        labelX,
        labelY,
      };
    }),
  };
}

type StatesCollection = FeatureCollection<Geometry, { id: string; name: string }>;

export interface LocatorCity {
  id: string;
  name: string;
  x: number;
  y: number;
  live: boolean;
}

export interface GermanyLocator {
  width: number;
  height: number;
  states: { id: string; name: string; d: string }[];
  cities: LocatorCity[];
}

const CITIES = [
  ...Object.values(COVERED).map(({ id, name, center }) => ({ id, name, ...center, live: true })),
  { id: "hamburg", name: "Hamburg", lon: 9.993, lat: 53.551, live: false },
  { id: "muenchen", name: "München", lon: 11.576, lat: 48.137, live: false },
  { id: "koeln", name: "Köln", lon: 6.96, lat: 50.937, live: false },
];

/** Small Germany outline with the covered and planned cities marked. */
export function buildGermanyLocator(states: StatesCollection, width = 200): GermanyLocator {
  const frame = frameFor(
    boundsOf(states.features.map((f) => f.geometry)),
    width,
  );
  return {
    width,
    height: frame.height,
    states: states.features.map((f) => ({
      id: f.properties.id,
      name: f.properties.name,
      d: toPath(frame, f.geometry, 0),
    })),
    cities: CITIES.map((c) => {
      const [x, y] = toSvgPoint(frame, c.lon, c.lat);
      return { id: c.id, name: c.name, x, y, live: c.live };
    }),
  };
}
