import type { MultiPolygon, Polygon } from "geojson";
import { describe, expect, it } from "vitest";

import { buildingYearToBracket, isPlausibleRentPerSqm } from "./data/crowdsourced";
import { boundsOf, dropSliverParts, frameFor, largestRingCenter, project, toPath } from "./geo-projection";
import { RENT_DOMAIN, RENT_STOPS, rentPosition, rentToColor } from "./rent-color";

const square = (x: number, y: number, s: number) => [
  [
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y + s],
    [x, y],
  ],
];

describe("rent colour scale", () => {
  it("hits every stop exactly", () => {
    for (const [value, color] of RENT_STOPS) expect(rentToColor(value)).toBe(color);
  });

  it("clamps outside the domain and greys out missing data", () => {
    expect(rentToColor(1)).toBe(RENT_STOPS[0][1]);
    expect(rentToColor(99)).toBe(RENT_STOPS[RENT_STOPS.length - 1][1]);
    expect(rentToColor(null)).toBe("#cbd5e1");
    expect(rentToColor(Number.NaN)).toBe("#cbd5e1");
  });

  it("interpolates between stops", () => {
    const mid = rentToColor((RENT_STOPS[0][0] + RENT_STOPS[1][0]) / 2);
    expect(mid).not.toBe(RENT_STOPS[0][1]);
    expect(mid).not.toBe(RENT_STOPS[1][1]);
    expect(mid).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("maps positions onto 0–1", () => {
    expect(rentPosition(RENT_DOMAIN.min)).toBe(0);
    expect(rentPosition(RENT_DOMAIN.max)).toBe(1);
    expect(rentPosition(-5)).toBe(0);
  });
});

describe("geo projection", () => {
  it("projects the equator to y = 0 and keeps longitude", () => {
    const [x, y] = project(13.4, 0);
    expect(x).toBe(13.4);
    expect(y).toBeCloseTo(0);
  });

  it("frames bounds to a fixed width and emits closed SVG paths", () => {
    const poly: Polygon = { type: "Polygon", coordinates: square(13, 52, 1) };
    const frame = frameFor(boundsOf([poly]), 100);
    expect(frame.width).toBe(100);
    expect(frame.height).toBeGreaterThan(100); // Mercator stretches at 52° N
    const d = toPath(frame, poly);
    expect(d.startsWith("M0.0,")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
  });

  it("drops surveying slivers but never empties a geometry", () => {
    const multi: MultiPolygon = {
      type: "MultiPolygon",
      coordinates: [square(13, 52, 0.1), square(13.5, 52.5, 0.0001)],
    };
    expect(dropSliverParts(multi).coordinates).toHaveLength(1);

    const allTiny: MultiPolygon = { type: "MultiPolygon", coordinates: [square(0, 0, 0.0001)] };
    expect(dropSliverParts(allTiny)).toBe(allTiny);
  });

  it("anchors labels on the largest part, not between exclaves", () => {
    const multi: MultiPolygon = {
      type: "MultiPolygon",
      coordinates: [square(13, 52, 0.2), square(14, 53, 0.01)],
    };
    const [lon, lat] = largestRingCenter(multi)!;
    expect(lon).toBeCloseTo(13.1);
    expect(lat).toBeCloseTo(52.1);
  });
});

describe("crowdsourced plausibility", () => {
  it.each([
    [2.99, false],
    [3, true],
    [14.5, true],
    [60, true],
    [60.01, false],
    [Number.POSITIVE_INFINITY, false],
  ])("%f €/m² plausible: %s", (value, expected) => {
    expect(isPlausibleRentPerSqm(value)).toBe(expected);
  });

  it("buckets building years", () => {
    expect(buildingYearToBracket(1900)).toBe("vor_1949");
    expect(buildingYearToBracket(1949)).toBe("1949_1990");
    expect(buildingYearToBracket(1991)).toBe("1991_2010");
    expect(buildingYearToBracket(2011)).toBe("nach_2010");
  });
});
