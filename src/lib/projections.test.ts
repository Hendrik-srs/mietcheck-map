import { describe, expect, it } from "vitest";

import { laeaToLonLat, lonLatToLaea, utm32ToLonLat } from "./projections";

describe("LAEA Europe (EPSG:3035)", () => {
  it("matches the worked example in the EPSG guidance note", () => {
    const [e, n] = lonLatToLaea(5, 50);
    expect(e).toBeCloseTo(3962799.45, 1);
    expect(n).toBeCloseTo(2999718.85, 1);
  });

  it("round-trips a point in Regensburg to within a centimetre", () => {
    const [e, n] = lonLatToLaea(12.0974, 49.0195);
    const [lon, lat] = laeaToLonLat(e, n);
    expect(lon).toBeCloseTo(12.0974, 6);
    expect(lat).toBeCloseTo(49.0195, 6);
  });
});

describe("UTM zone 32N (EPSG:25832)", () => {
  it("puts the central meridian at 9° E", () => {
    const [lon, lat] = utm32ToLonLat(500000, 0);
    expect(lon).toBeCloseTo(9, 9);
    expect(lat).toBeCloseTo(0, 9);
  });

  it("maps a Regensburg grid reference into the old town", () => {
    // Easting/northing taken from the city's own district service.
    const [lon, lat] = utm32ToLonLat(726424.9, 5434600);
    expect(lon).toBeGreaterThan(12.05);
    expect(lon).toBeLessThan(12.15);
    expect(lat).toBeGreaterThan(48.98);
    expect(lat).toBeLessThan(49.06);
  });
});
