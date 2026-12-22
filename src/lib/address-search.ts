import {
  matchHouse,
  normalizeStreet,
  parseAddress,
  streetMatch,
  type House,
} from "@/lib/address-match";
import { CITIES, inBounds, type CityId } from "@/lib/cities";
import { findInCatalogue } from "@/lib/data/address-catalogue";

/**
 * Address search through Photon (Komoot), an OpenStreetMap geocoder built
 * for type-ahead. Used for the suggestions while typing and, together with
 * Berlin's official address list, for addresses typed out in full.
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

async function fetchFeatures(query: string, cityId: CityId): Promise<PhotonFeature[]> {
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
  return (body.features ?? []).filter((feature) => isInCity(feature, cityId));
}

/** The box around a city also covers its neighbours: Teltow has a Kantstraße too. */
function isInCity({ geometry, properties }: PhotonFeature, cityId: CityId): boolean {
  const [lon, lat] = geometry.coordinates;
  return inBounds(cityId, lat, lon) && (properties.city ?? CITIES[cityId].name) === CITIES[cityId].name;
}

export async function searchAddresses(
  query: string,
  cityId: CityId,
  limit = 6,
): Promise<AddressSuggestion[]> {
  const suggestions = parseFeatures(await fetchFeatures(query, cityId), cityId);
  // For a misspelt street Photon may list other house numbers first.
  const { number } = parseAddress(query, CITIES[cityId].name);
  const isTyped = (s: AddressSuggestion) =>
    s.kind === "address" && number != null && Number(s.label.match(/ (\d+)[^\s,]*,/)?.[1]) === number;
  return suggestions.sort((a, b) => Number(isTyped(b)) - Number(isTyped(a))).slice(0, limit);
}

export function parseFeatures(features: PhotonFeature[], cityId: CityId): AddressSuggestion[] {
  const seen = new Set<string>();
  const out: AddressSuggestion[] = [];

  for (const feature of features) {
    if (!isInCity(feature, cityId)) continue;
    const { geometry, properties: p } = feature;
    const [lon, lat] = geometry.coordinates;
    const context = [p.district, p.postcode].filter(Boolean).join(" · ") || null;

    if (p.street && p.housenumber) {
      const place = [p.postcode, CITIES[cityId].name].filter(Boolean).join(" ");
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

export type Located =
  | { kind: "found"; lat: number; lon: number; displayName: string }
  /** The same street and number exist more than once. */
  | { kind: "ambiguous"; postcodes: string[] }
  | { kind: "no-number" }
  | { kind: "not-found" };

/**
 * Resolves an address typed without picking a suggestion.
 *
 * Berlin's own list goes first when a postcode is given: it is official and
 * needs nobody else. Otherwise Photon is asked. It misses some houses but
 * knows their street, and with it the postcode the official list needs.
 *
 * Throws only if Photon is unreachable and the list could not answer.
 */
export async function locateAddress(text: string, cityId: CityId): Promise<Located> {
  const city = CITIES[cityId];
  const typed = parseAddress(text, city.name);
  const { number } = typed;
  if (number == null) return { kind: "no-number" };

  const decide = (houses: House[]): Located | null => {
    const match = matchHouse(houses, typed);
    if (match.kind === "none") return null;
    if (match.kind === "ambiguous") return match;
    const { street, number: nr, postcode, lat, lon } = match.house;
    const place = [postcode, city.name].filter(Boolean).join(" ");
    return { kind: "found", lat, lon, displayName: `${street} ${nr}, ${place}` };
  };
  const fromCatalogue = async (street: string, postcodes: string[]) => {
    if (cityId !== "berlin") return null;
    try {
      return decide(await findInCatalogue(street, number, postcodes));
    } catch (error) {
      console.error("[address-catalogue]", error);
      return null;
    }
  };

  if (typed.postcode) {
    const hit = await fromCatalogue(normalizeStreet(typed.street), [typed.postcode]);
    if (hit) return hit;
  }

  const house = `${typed.street} ${number}${typed.letter ?? ""}`;
  const place = [typed.postcode, city.name].filter(Boolean).join(" ");
  const features = await fetchFeatures(`${house}, ${place}`, cityId);
  const hit = decide(
    features.flatMap(({ geometry, properties: p }) =>
      p.street && p.housenumber
        ? [
            {
              street: p.street,
              number: p.housenumber,
              postcode: p.postcode ?? null,
              lon: geometry.coordinates[0],
              lat: geometry.coordinates[1],
            },
          ]
        : [],
    ),
  );
  if (hit) return hit;

  const streets = features
    .flatMap(({ properties: p }) => {
      const name = p.street ?? (p.osm_key === "highway" ? p.name : undefined);
      return name && p.postcode ? [{ name, postcode: p.postcode, fit: streetMatch(typed.street, name) }] : [];
    })
    .filter((s) => s.fit > 0)
    .sort((a, b) => b.fit - a.fit);
  const postcodes = streets.filter((s) => s.name === streets[0].name).map((s) => s.postcode);
  return (
    (streets.length > 0 && (await fromCatalogue(streets[0].name, [...new Set(postcodes)]))) || {
      kind: "not-found",
    }
  );
}
