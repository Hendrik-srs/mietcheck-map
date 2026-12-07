import { CITIES, inBounds, type CityId } from "@/lib/cities";

/**
 * Address search through Photon (Komoot), an OpenStreetMap geocoder built
 * for type-ahead. Used for the suggestions while typing and, with the same
 * parsing, for addresses someone typed out in full without picking one.
 *
 * Called from the server only (route handler and server action), so the
 * visitor's IP and half-typed address never reach a third party.
 */

const PHOTON_URL = "https://photon.komoot.io/api/";

export interface AddressSuggestion {
  /**
   * A full address ("Sonnenallee 100, 12045 Berlin") or, while the house
   * number is still missing, the street on its own. Streets are offered
   * because that is what people type first — without them the list stays
   * empty until the very last characters.
   */
  kind: "address" | "street";
  label: string;
  /** Neighbourhood and postcode, shown as secondary text. */
  context: string | null;
  /**
   * Only set for full addresses. A street's coordinates would point at its
   * midpoint, which is the wrong building for a location lookup.
   */
  lat: number | null;
  lon: number | null;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    city?: string;
    district?: string;
    osm_key?: string;
  };
}

export async function searchAddresses(
  query: string,
  cityId: CityId,
  limit = 6,
): Promise<AddressSuggestion[]> {
  const city = CITIES[cityId];
  const { minLon, minLat, maxLon, maxLat } = city.bounds;
  const url = new URL(PHOTON_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("lat", String(city.center.lat));
  url.searchParams.set("lon", String(city.center.lon));
  url.searchParams.set("bbox", [minLon, minLat, maxLon, maxLat].join(","));
  url.searchParams.set("lang", "de");
  url.searchParams.set("limit", "10");

  const response = await fetch(url, {
    headers: { "Accept-Language": "de" },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error(`Photon: HTTP ${response.status}`);
  const body = (await response.json()) as { features?: PhotonFeature[] };
  return parseFeatures(body.features ?? [], cityId).slice(0, limit);
}

export function parseFeatures(features: PhotonFeature[], cityId: CityId): AddressSuggestion[] {
  const seen = new Set<string>();
  const out: AddressSuggestion[] = [];

  for (const { geometry, properties: p } of features) {
    const [lon, lat] = geometry.coordinates;
    if (!inBounds(cityId, lat, lon)) continue;
    const context = [p.district, p.postcode].filter(Boolean).join(" · ") || null;

    if (p.street && p.housenumber) {
      const place = [p.postcode, p.city ?? CITIES[cityId].name].filter(Boolean).join(" ");
      const label = `${p.street} ${p.housenumber}, ${place}`;
      // Photon returns the plain address and any POI at it as separate hits.
      if (seen.has(label)) continue;
      seen.add(label);
      out.push({ kind: "address", label, context, lat, lon });
    } else if (p.osm_key === "highway" && p.name) {
      const key = `${p.name}|${p.postcode ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ kind: "street", label: p.name, context, lat: null, lon: null });
    }
  }

  // Full addresses first: they are what the check actually needs.
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "address" ? -1 : 1));
}

/**
 * Resolves an address typed without picking a suggestion. Returns null
 * rather than a near miss: without a house number the location could be
 * off by a whole street.
 */
export async function geocodeAddress(
  query: string,
  cityId: CityId,
): Promise<{ lat: number; lon: number; displayName: string } | null> {
  const text = query.toLowerCase().includes(cityId) ? query : `${query}, ${CITIES[cityId].name}`;
  const hit = (await searchAddresses(text, cityId)).find((s) => s.kind === "address");
  return hit && hit.lat != null && hit.lon != null
    ? { lat: hit.lat, lon: hit.lon, displayName: hit.label }
    : null;
}
