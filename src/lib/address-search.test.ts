import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { House } from "./address-match";
import { locateAddress, parseFeatures, searchAddresses } from "./address-search";
import { CITIES, CITY_IDS, inBounds, isCityId } from "./cities";
import { findInCatalogue, likePattern, parsePoint } from "./data/address-catalogue";

vi.mock("./data/address-catalogue", async (original) => ({
  ...(await original<typeof import("./data/address-catalogue")>()),
  findInCatalogue: vi.fn(),
}));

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
    // Inside the box around Berlin, but a town of its own.
    const teltow = { street: "Kantstraße", housenumber: "12", postcode: "14513", city: "Teltow" };
    expect(parseFeatures([feature(13.27, 52.4, teltow)], "berlin")).toHaveLength(0);
  });
});

describe("locateAddress", () => {
  const catalogue = vi.mocked(findInCatalogue);
  const photon = vi.fn();
  const answer = (...features: object[]) => photon.mockResolvedValue(Response.json({ features }));
  const official: House = {
    street: "Karl-Marx-Straße",
    number: "12",
    postcode: "12043",
    lat: 52.48,
    lon: 13.43,
  };

  beforeEach(() => {
    vi.stubGlobal("fetch", photon);
    vi.spyOn(console, "error").mockImplementation(() => {});
    catalogue.mockResolvedValue([]);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    photon.mockReset();
    catalogue.mockReset();
  });

  it("needs no geocoder when the postcode is given", async () => {
    photon.mockRejectedValue(new Error("down"));
    catalogue.mockResolvedValue([official]);
    expect(await locateAddress("Karl-Marx-Str. 12, 12043 Berlin", "berlin")).toMatchObject({
      kind: "found",
      displayName: "Karl-Marx-Straße 12, 12043 Berlin",
    });
    expect(photon).not.toHaveBeenCalled();
  });

  it("finds a house the geocoder doesn't know through its street's postcode", async () => {
    answer(feature(13.43, 52.48, { osm_key: "highway", name: "Karl-Marx-Straße", postcode: "12043" }));
    catalogue.mockResolvedValue([official]);
    expect(await locateAddress("Karl-Marx-Straße 12", "berlin")).toMatchObject({ kind: "found" });
    expect(catalogue).toHaveBeenCalledWith("Karl-Marx-Straße", 12, ["12043"]);
  });

  it("doesn't confuse a street with its namesake in the next town", async () => {
    const kant = { street: "Kantstraße", housenumber: "12" };
    answer(
      feature(13.324, 52.505, { ...kant, postcode: "10623", city: "Berlin" }),
      feature(13.27, 52.4, { ...kant, postcode: "14513", city: "Teltow" }),
    );
    expect(await locateAddress("Kantstr. 12", "berlin")).toMatchObject({
      kind: "found",
      displayName: "Kantstraße 12, 10623 Berlin",
    });
  });

  it("suggests the typed house number first", async () => {
    answer(
      feature(13.46, 52.47, { street: "Sonnenallee", housenumber: "255", postcode: "12057" }),
      feature(13.439, 52.482, { street: "Sonnenallee", housenumber: "100", postcode: "12045" }),
    );
    const labels = (await searchAddresses("Sonnenalle 100", "berlin")).map((s) => s.label);
    expect(labels).toEqual(["Sonnenallee 100, 12045 Berlin", "Sonnenallee 255, 12057 Berlin"]);
  });

  it("rejects a hit in another street", async () => {
    answer(feature(13.37, 52.5, { street: "Marlene-Dietrich-Platz", housenumber: "1", postcode: "10785" }));
    expect(await locateAddress("Potsdamer Platz 1", "berlin")).toEqual({ kind: "not-found" });
  });

  it("still asks the geocoder when the catalogue fails", async () => {
    catalogue.mockRejectedValue(new Error("statement timeout"));
    answer(feature(13.439, 52.482, { street: "Sonnenallee", housenumber: "100", postcode: "12045" }));
    expect(await locateAddress("Sonnenallee 100, 12045", "berlin")).toMatchObject({ kind: "found" });
  });

  it("says so when the house number is missing or nobody can be reached", async () => {
    expect(await locateAddress("Sonnenallee", "berlin")).toEqual({ kind: "no-number" });
    photon.mockResolvedValue(new Response("", { status: 503 }));
    await expect(locateAddress("Sonnenallee 100", "berlin")).rejects.toThrow("503");
  });

  it("leaves Berlin's catalogue out of other cities", async () => {
    answer(feature(12.0953, 49.0195, { street: "Wahlenstraße", housenumber: "10", postcode: "93047" }));
    expect(await locateAddress("Wahlenstraße 10, 93047", "regensburg")).toMatchObject({
      displayName: "Wahlenstraße 10, 93047 Regensburg",
    });
    expect(catalogue).not.toHaveBeenCalled();
  });
});

describe("address catalogue", () => {
  it("reads a PostGIS point", () => {
    // A row as the API returned it: Steinbindeweg 31 in Grünau.
    const point = parsePoint("0101000020E6100000B11025738F2D2B40BBC725D058344A40");
    expect(point?.lon).toBeCloseTo(13.589, 3);
    expect(point?.lat).toBeCloseTo(52.409, 3);
    expect(parsePoint(null)).toBeNull();
    expect(parsePoint("0101")).toBeNull();
  });

  it("lets nothing typed act as a wildcard", () => {
    expect(likePattern("karl marx straße")).toBe("karl_marx_straße");
    expect(likePattern("%*\\")).toBe("___");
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
