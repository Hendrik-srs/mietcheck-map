import type { House } from "@/lib/address-match";
import { createStaticClient } from "@/lib/supabase/static";

/**
 * Berlin's official address list, which we already hold for the Wohnlage.
 *
 * It knows every classified house, answers from our own database and cannot
 * be rate-limited by anyone. Its index starts with the postcode, so a lookup
 * needs at least one: typed by the visitor or learned from the geocoder.
 */
export async function findInCatalogue(
  street: string,
  number: number,
  postcodes: string[],
): Promise<House[]> {
  if (postcodes.length === 0) return [];
  const { data, error } = await createStaticClient()
    .from("berlin_wohnlagen")
    .select("strasse, hausnummer, plz, geom")
    .in("plz", postcodes)
    .ilike("strasse", likePattern(street))
    // Stored as "007" and "012A".
    .like("hausnummer", `${String(number).padStart(3, "0")}%`)
    .limit(50);
  if (error) throw error;

  return (data ?? []).flatMap((row) => {
    const point = parsePoint(row.geom);
    if (!point) return [];
    return [
      {
        street: row.strasse,
        number: String(row.hausnummer).replace(/^0+(?=\d)/, ""),
        postcode: row.plz,
        ...point,
      },
    ];
  });
}

/**
 * "_" stands for any one character, so "Karl Marx Straße" also finds
 * "Karl-Marx-Straße", and nothing typed can act as a wildcard of its own.
 */
export function likePattern(street: string): string {
  return street.replace(/[^\p{L}\p{N}]/gu, "_");
}

/**
 * Reads a PostGIS point. The API returns it as EWKB in hex: one byte for the
 * byte order, four for the type, four for the coordinate system, then
 * longitude and latitude as eight-byte numbers.
 */
export function parsePoint(hex: unknown): { lon: number; lat: number } | null {
  if (typeof hex !== "string" || !/^0101000020E6100000[0-9A-F]{32}$/i.test(hex)) return null;
  const bytes = Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
  const view = new DataView(bytes.buffer);
  return { lon: view.getFloat64(9, true), lat: view.getFloat64(17, true) };
}
