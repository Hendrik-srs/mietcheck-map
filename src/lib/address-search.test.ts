import { describe, expect, it } from "vitest";

import { parseFeatures } from "./address-search";
import { CITIES, CITY_IDS, inBounds, isCityId } from "./cities";

const feature = (lon: number, lat: number, properties: object) => ({
  geometry: { coordinates: [lon, lat] as [number, number] },
  properties,
});

describe("parseFeatures", () => {
  const house = { street: "Wahlenstraße", housenumber: "10", postcode: "93047", city: "Regensburg" };

  it("turns houses into full addresses and merges a shop at the same one", () => {
    const out = parseFeatures(
      [feature(12.0953, 49.0195, house), feature(12.0954, 49.0195, { ...house, name: "Laden" })],
      "regensburg",
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      kind: "address",
      label: "Wahlenstraße 10, 93047 Regensburg",
      lat: 49.0195,
    });
  });

  it("offers streets without coordinates, after full addresses", () => {
    const out = parseFeatures(
      [
        feature(12.09, 49.01, { osm_key: "highway", name: "Wahlenstraße", postcode: "93047" }),
        feature(12.0953, 49.0195, house),
      ],
      "regensburg",
    );
    expect(out.map((s) => s.kind)).toEqual(["address", "street"]);
    expect(out[1].lat).toBeNull();
  });

  it("drops hits outside the chosen city", () => {
    expect(parseFeatures([feature(12.0953, 49.0195, house)], "berlin")).toHaveLength(0);
  });
});

describe("cities", () => {
  it("keeps every city's centre inside its own bounds and no other's", () => {
    for (const id of CITY_IDS) {
      const { lat, lon } = CITIES[id].center;
      expect(CITY_IDS.filter((other) => inBounds(other, lat, lon))).toEqual([id]);
    }
  });

  it("rejects unknown ids, including inherited object keys", () => {
    expect(isCityId("berlin")).toBe(true);
    expect(isCityId("toString")).toBe(false);
    expect(isCityId(null)).toBe(false);
  });
});
