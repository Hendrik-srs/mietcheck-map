/**
 * The cities we cover and everything that differs between them outside the
 * database. Adding a city means: an entry here, a Mietspiegel module under
 * `lib/mietspiegel/`, and an ingest script. Safe to import on the client.
 */

export type CityId = "berlin" | "regensburg";

export interface City {
  id: CityId;
  name: string;
  /** "Berliner", "Regensburger" */
  adjective: string;
  center: { lon: number; lat: number };
  /** Generous box around the city: validates coordinates, biases search. */
  bounds: { minLon: number; minLat: number; maxLon: number; maxLat: number };
  /** Map camera. */
  zoom: number;
  district: { singular: string; plural: string };
  /** Name of the finer level below a district. */
  part: string;
  /** Overview page of the city. */
  href: string;
  mietspiegel: { short: string; validFrom: string };
  /** Where to get a rent checked for real. */
  advice: { name: string; url: string };
  /** Comes with coordinates, so the example works without the geocoder. */
  demo: {
    address: string;
    lat: number;
    lon: number;
    sizeSqm: string;
    monthlyRent: string;
    buildingYear: string;
  };
}

export const CITIES: Record<CityId, City> = {
  berlin: {
    id: "berlin",
    name: "Berlin",
    adjective: "Berliner",
    center: { lon: 13.405, lat: 52.52 },
    bounds: { minLon: 13.08, minLat: 52.33, maxLon: 13.77, maxLat: 52.68 },
    zoom: 9.4,
    district: { singular: "Bezirk", plural: "Bezirke" },
    part: "Ortsteil",
    href: "/bezirke",
    mietspiegel: { short: "Mietspiegel 2026", validFrom: "28. Mai 2026" },
    advice: { name: "Berliner Mieterverein", url: "https://www.berliner-mieterverein.de/" },
    demo: {
      address: "Sonnenallee 100, 12045 Berlin",
      lat: 52.48206,
      lon: 13.43896,
      sizeSqm: "62",
      monthlyRent: "850",
      buildingYear: "1965",
    },
  },
  regensburg: {
    id: "regensburg",
    name: "Regensburg",
    adjective: "Regensburger",
    center: { lon: 12.0974, lat: 49.0134 },
    bounds: { minLon: 12.0, minLat: 48.94, maxLon: 12.22, maxLat: 49.09 },
    zoom: 11.3,
    district: { singular: "Stadtbezirk", plural: "Stadtbezirke" },
    part: "Unterbezirk",
    href: "/regensburg",
    mietspiegel: { short: "Mietspiegel 2026", validFrom: "1. März 2026" },
    advice: { name: "Mieterbund Regensburg", url: "https://www.mieterbund-regensburg.de/" },
    demo: {
      address: "Wahlenstraße 10, 93047 Regensburg",
      lat: 49.01953,
      lon: 12.0953,
      sizeSqm: "48",
      monthlyRent: "690",
      buildingYear: "1972",
    },
  },
};

export const CITY_IDS = Object.keys(CITIES) as CityId[];

export function isCityId(value: unknown): value is CityId {
  return typeof value === "string" && Object.hasOwn(CITIES, value);
}

export function inBounds(city: CityId, lat: number, lon: number): boolean {
  const b = CITIES[city].bounds;
  return lat >= b.minLat && lat <= b.maxLat && lon >= b.minLon && lon <= b.maxLon;
}
