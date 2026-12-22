/**
 * Decides which house someone means by the address they typed.
 *
 * A geocoder always returns its best guess, and a guess is not good enough
 * here: "Sonnenalle 100" used to come back as number 255, and "Potsdamer
 * Platz 1" as a house on the next square. So every hit has to show the same
 * street and the same number, and where several houses qualify we ask
 * instead of picking one.
 *
 * Pure functions, no I/O (see address-match.test.ts).
 */

export interface TypedAddress {
  street: string;
  /** Digits only; null while the house number is missing. */
  number: number | null;
  /** "a" in "12a", lower case. */
  letter: string | null;
  postcode: string | null;
}

export interface House {
  street: string;
  /** As published: "12", "12A", "12-14". */
  number: string;
  postcode: string | null;
  lat: number;
  lon: number;
}

const HOUSE = /^(.*\D)\s*(\d{1,4})\s*([a-z])?$/i;

/** Splits "Kantstr. 12a, 10623 Berlin" into its parts. */
export function parseAddress(text: string, cityName: string): TypedAddress {
  const postcode = text.match(/\b\d{5}\b/)?.[0] ?? null;
  const parts = text
    .replace(/\b\d{5}\b/, " ")
    .split(",")
    .map((part) =>
      part
        .trim()
        .replace(new RegExp(`(^|\\s)${cityName}$`, "i"), "")
        // "12-14" is one building; its first number is enough to find it.
        .replace(/(\d\s*[a-z]?)\s*[-–/]\s*\d+\s*[a-z]?$/i, "$1")
        .trim(),
    )
    .filter(Boolean);

  for (const part of parts) {
    const match = part.match(HOUSE);
    if (!match) continue;
    return {
      street: match[1].trim().replace(/\s+(haus)?nr\.?$/i, ""),
      number: Number(match[2]),
      letter: match[3]?.toLowerCase() ?? null,
      postcode,
    };
  }
  return { street: parts[0] ?? "", number: null, letter: null, postcode };
}

/** One spelling for "Karl-Marx-Str.", "karl marx strasse", "Karl-Marx-Straße". */
export function normalizeStreet(name: string): string {
  return name
    .toLowerCase()
    .replace(/strasse/g, "straße")
    .replace(/str(\.|(?=[\s-]|$))/g, "straße")
    .replace(/[\s-]+/g, " ")
    .trim();
}

/** Letters to add, drop or swap to turn one word into the other. */
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** 2 = same street, 1 = the same but for a typo, 0 = a different one. */
export function streetMatch(typed: string, found: string): 0 | 1 | 2 {
  const a = normalizeStreet(typed);
  const b = normalizeStreet(found);
  if (a === b) return 2;
  // One slip per eight letters. The first letter has to be right: people
  // rarely miss it, and it keeps Ringstraße from becoming Bingstraße.
  const allowed = Math.max(1, Math.floor(a.length / 8));
  return a[0] === b[0] && editDistance(a, b) <= allowed ? 1 : 0;
}

export type Match =
  | { kind: "found"; house: House }
  | { kind: "ambiguous"; postcodes: string[] }
  | { kind: "none" };

export function matchHouse(houses: House[], typed: TypedAddress): Match {
  let best: House[] = [];
  let bestScore = 0;
  for (const house of houses) {
    const street = streetMatch(typed.street, house.street);
    if (street === 0 || parseInt(house.number, 10) !== typed.number) continue;
    const letter = house.number.match(/^\d+\s*([a-z])$/i)?.[1].toLowerCase() ?? null;
    // Street before postcode before letter: a mistyped postcode is more
    // likely than a house that exists twice under almost the same name.
    const score =
      street * 100 +
      (typed.postcode && house.postcode === typed.postcode ? 10 : 0) +
      (letter === typed.letter ? 2 : letter === null ? 1 : 0);
    if (score > bestScore) {
      best = [house];
      bestScore = score;
    } else if (score === bestScore) {
      best.push(house);
    }
  }
  if (best.length === 0) return { kind: "none" };
  const postcodes = [...new Set(best.flatMap((h) => h.postcode ?? []))].sort();
  return postcodes.length > 1 ? { kind: "ambiguous", postcodes } : { kind: "found", house: best[0] };
}
