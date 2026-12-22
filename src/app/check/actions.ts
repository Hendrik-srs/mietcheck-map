"use server";

import { z } from "zod";

import { locateAddress } from "@/lib/address-search";
import { CITIES, inBounds, isCityId, type CityId } from "@/lib/cities";
import {
  assessFairness,
  assessMietspiegel,
  type FairnessAssessment,
  type MietspiegelAssessment,
} from "@/lib/assess";
import {
  submitCrowdsourcedRent,
  buildingYearToBracket,
  isPlausibleRentPerSqm,
  PLAUSIBLE_RENT_PER_SQM,
} from "@/lib/data/crowdsourced";
import {
  findDistrictByPoint,
  findStadtseite,
  type DistrictRentLookup,
} from "@/lib/data/fairness";
import {
  getRegensburgRents,
  REGENSBURG_ASKED,
  REGENSBURG_PAID,
} from "@/lib/data/regensburg";
import {
  BERLIN_FEATURE_GROUPS,
  BERLIN_LAST_YEAR,
  berlinReference,
  WOHNLAGE_LABEL,
  type BerlinFeatures,
} from "@/lib/mietspiegel/berlin";
import {
  REGENSBURG_FEATURES,
  REGENSBURG_FLOORS,
  REGENSBURG_LAST_YEAR,
  REGENSBURG_SIZE,
  regensburgReference,
} from "@/lib/mietspiegel/regensburg";
import type { RentReference } from "@/lib/mietspiegel/types";
import { parseGermanNumber } from "@/lib/parse-number";

/** A text field holding a number in German notation. */
const numberField = (range: z.ZodNumber) => z.string().transform(parseGermanNumber).pipe(range);

const schema = z.object({
  address: z.string().trim().min(5, "Bitte vollständige Adresse eingeben.").max(200),
  sizeSqm: numberField(
    z
      .number({ error: "Bitte eine Zahl eingeben, zum Beispiel 62,5." })
      .gt(5, "Wohnfläche zu klein.")
      .lt(1000, "Wohnfläche zu groß."),
  ),
  monthlyRent: numberField(
    z
      .number({ error: "Bitte eine Zahl eingeben, zum Beispiel 850." })
      .gt(50, "Miete zu niedrig.")
      .lt(20000, "Miete zu hoch."),
  ),
  buildingYear: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "Bitte vierstellig eingeben, zum Beispiel 1965.")
    .transform((v) => (v === "" ? null : Number(v)))
    // Regensburg's old town has houses from the 13th century, so no lower
    // limit beyond the four digits.
    .refine((v) => v == null || (v >= 1000 && v <= new Date().getFullYear() + 1), {
      error: "Dieses Baujahr kann nicht stimmen.",
    }),
});

type Field = "address" | "sizeSqm" | "monthlyRent" | "buildingYear" | "share" | "_form";

export interface SourceLink {
  name: string;
  url: string | null;
}

export interface CheckResult {
  city: CityId;
  /** ISO date, for the printed version. */
  checkedAt: string;
  address: string;
  displayName: string;
  sizeSqm: number;
  monthlyRent: number;
  buildingYear: number | null;
  /** District the figures refer to, and the finer part if there is one. */
  district: { name: string; part: string | null };
  /** "einfache Wohnlage" etc., with a remark on how certain it is. */
  location: { label: string; note: string } | null;
  market: { label: string; sub: string; source: SourceLink; assessment: FairnessAssessment };
  /** What sitting tenants in the district pay — only where the census is ingested. */
  paid: { value: number; sub: string; source: SourceLink } | null;
  mietspiegel: MietspiegelAssessment | null;
  /** Why there is no Mietspiegel value although a year was given. */
  mietspiegelGap: string | null;
  shared: boolean;
}

export interface CheckFormState {
  status: "idle" | "error" | "success";
  errors?: Partial<Record<Field, string>>;
  // Echo back what the user typed so the form keeps its values after a failed submit.
  values?: {
    address: string;
    sizeSqm: string;
    monthlyRent: string;
    buildingYear: string;
    share: boolean;
  };
  result?: CheckResult;
}

/**
 * Coordinates of the suggestion the user picked. Client-supplied, so they
 * are checked against the city — a bad value would only mislead the sender,
 * but falling back to the geocoder is both safer and more helpful.
 */
function coordinatesFromForm(formData: FormData, city: CityId) {
  if (!formData.get("lat") || !formData.get("lon")) return null;
  const lat = Number(formData.get("lat"));
  const lon = Number(formData.get("lon"));
  return Number.isFinite(lat) && Number.isFinite(lon) && inBounds(city, lat, lon)
    ? { lat, lon }
    : null;
}

interface Comparison {
  location: CheckResult["location"];
  market: { value: number; label: string; sub: string; source: SourceLink; yardstick: string } | null;
  paid: CheckResult["paid"];
  reference: RentReference | null;
  gap: string | null;
}

async function compareBerlin(
  district: DistrictRentLookup,
  sizeSqm: number,
  year: number | null,
  formData: FormData,
): Promise<Comparison> {
  let reference: RentReference | null = null;
  let gap: string | null = null;

  if (year != null && year > BERLIN_LAST_YEAR) {
    gap = `Der Berliner Mietspiegel 2026 gilt für Gebäude, die bis Ende ${BERLIN_LAST_YEAR} bezugsfertig waren.`;
  } else if (year != null && district.wohnlage) {
    const features: BerlinFeatures = {};
    for (const { id } of BERLIN_FEATURE_GROUPS) {
      const value = formData.get(`gruppe_${id}`);
      if (value === "1") features[id] = 1;
      else if (value === "-1") features[id] = -1;
    }
    // Only buildings from 1973 to 1990 are split into West and Ost.
    const needsSide = year >= 1973 && year <= 1990;
    const seite = needsSide ? await findStadtseite(district) : "west";
    if (seite) {
      reference = berlinReference({ wohnlage: district.wohnlage, baujahr: year, sizeSqm, seite, features });
    } else {
      gap = "Für diese Adresse ist nicht bekannt, ob sie im früheren West- oder Ostteil liegt. Davon hängt bei Baujahren von 1973 bis 1990 der Mietspiegelwert ab.";
    }
  }

  const until = district.rentPeriodEnd?.slice(0, 4);
  return {
    location: district.wohnlage
      ? {
          label: `${WOHNLAGE_LABEL[district.wohnlage]} Wohnlage`,
          note:
            district.wohnlageDistanceM != null && district.wohnlageDistanceM > 50
              ? `nächste klassifizierte Adresse ${Math.round(district.wohnlageDistanceM)} m entfernt`
              : "amtlich klassifiziert, Mietspiegel 2026",
        }
      : null,
    market:
      district.rentMedian == null
        ? null
        : {
            value: district.rentMedian,
            label: "Markt heute",
            sub: `Angebotsmieten ${district.parentDistrictName}${until ? `, ${until}` : ""}`,
            source: {
              name: district.rentSourceName ?? "IBB Wohnungsmarktbericht",
              url: district.rentSourceUrl,
            },
            yardstick: "dem Bezirks-Median",
          },
    paid: null,
    reference,
    gap,
  };
}

async function compareRegensburg(
  district: DistrictRentLookup,
  sizeSqm: number,
  year: number | null,
  formData: FormData,
): Promise<Comparison> {
  const name = district.parentDistrictName;
  let reference: RentReference | null = null;
  let gap: string | null = null;

  if (year != null) {
    const chosen = new Set(formData.getAll("merkmal").map(String));
    const floor = REGENSBURG_FLOORS.find((f) => f.id === formData.get("boden"))?.id;
    reference = regensburgReference({
      stadtbezirk: name,
      baujahr: year,
      sizeSqm,
      features: REGENSBURG_FEATURES.filter((f) => chosen.has(f.id)).map((f) => f.id),
      floor,
      modernisations: Number(formData.get("modernisierungen")) || 0,
    });
    if (!reference) {
      gap =
        year > REGENSBURG_LAST_YEAR
          ? `Der Regensburger Mietspiegel 2026 gilt für Gebäude bis Baujahr ${REGENSBURG_LAST_YEAR}.`
          : `Der Regensburger Mietspiegel 2026 gilt für Wohnungen von ${REGENSBURG_SIZE.min} bis ${REGENSBURG_SIZE.max} m².`;
    }
  }

  const paid = (await getRegensburgRents()).find((d) => d.id === district.parentDistrictId);
  return {
    location: null, // part of the Mietspiegel calculation, shown there
    market: {
      value: REGENSBURG_ASKED.value,
      label: "Markt heute",
      sub: `Angebotsmieten Regensburg, ${REGENSBURG_ASKED.year}`,
      source: {
        name: "Deutschlandatlas (BBSR)",
        url: "https://www.deutschlandatlas.bund.de/DE/Karten/Wie-wir-wohnen/040-Mieten.html",
      },
      yardstick: "dem Regensburger Angebots-Durchschnitt",
    },
    paid: paid
      ? {
          value: paid.value,
          sub: `Bestandsmieten ${name}, ${REGENSBURG_PAID.year}`,
          source: {
            name: "Zensus 2022",
            url: "https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Zensus2022/_inhalt.html",
          },
        }
      : null,
    reference,
    gap,
  };
}

export async function runFairnessCheck(
  _prev: CheckFormState,
  formData: FormData,
): Promise<CheckFormState> {
  const stadt = formData.get("stadt");
  const cityId: CityId = isCityId(stadt) ? stadt : "berlin";
  const city = CITIES[cityId];

  const values = {
    address: String(formData.get("address") ?? ""),
    sizeSqm: String(formData.get("sizeSqm") ?? ""),
    monthlyRent: String(formData.get("monthlyRent") ?? ""),
    buildingYear: String(formData.get("buildingYear") ?? ""),
    share: formData.get("share") === "on",
  };
  const fail = (errors: CheckFormState["errors"]): CheckFormState => ({
    status: "error",
    values,
    errors,
  });

  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors;
    return fail({
      address: flat.address?.[0],
      sizeSqm: flat.sizeSqm?.[0],
      monthlyRent: flat.monthlyRent?.[0],
      buildingYear: flat.buildingYear?.[0],
    });
  }
  const { address, sizeSqm, monthlyRent } = parsed.data;
  const { buildingYear } = parsed.data;

  const picked = coordinatesFromForm(formData, cityId);
  let place = picked ? { ...picked, displayName: address } : null;
  if (!place) {
    // Berlin's official address list answers without the search service, but
    // only with a postcode. Worth a hint where one could still help.
    const addPostcode = cityId === "berlin" && !/\b\d{5}\b/.test(address);
    let located;
    try {
      located = await locateAddress(address, cityId);
    } catch (e) {
      console.error("[check] geocoding error", e);
      return fail({
        address: addPostcode
          ? "Die Adresssuche ist gerade nicht erreichbar. Mit Postleitzahl klappt es trotzdem, zum Beispiel „Sonnenallee 100, 12045“."
          : "Die Adresssuche ist gerade nicht erreichbar. Bitte später erneut versuchen.",
      });
    }
    if (located.kind === "no-number") {
      return fail({
        address: `Bitte die Hausnummer ergänzen, zum Beispiel „${city.demo.address.split(",")[0]}“.`,
      });
    }
    if (located.kind === "ambiguous") {
      return fail({
        address: `Diese Adresse gibt es in ${city.name} mehrmals (${located.postcodes.join(", ")}). Bitte die Postleitzahl ergänzen.`,
      });
    }
    if (located.kind === "not-found") {
      return fail({
        address: `Adresse in ${city.name} nicht gefunden. Bitte Straße und Hausnummer prüfen${
          addPostcode ? " oder die Postleitzahl ergänzen" : ""
        }.`,
      });
    }
    place = located;
  }

  let district: DistrictRentLookup | null;
  let comparison: Comparison;
  try {
    district = await findDistrictByPoint(cityId, place.lon, place.lat);
    if (!district) {
      return fail({ address: `Diese Adresse liegt außerhalb von ${city.name}.` });
    }
    const compare = cityId === "berlin" ? compareBerlin : compareRegensburg;
    comparison = await compare(district, sizeSqm, buildingYear, formData);
  } catch (e) {
    console.error("[check] lookup error", e);
    return fail({ _form: "Die Vergleichsdaten sind gerade nicht erreichbar. Bitte später erneut versuchen." });
  }

  const { market } = comparison;
  if (!market) {
    return fail({
      _form: `Für ${district.parentDistrictName} liegen aktuell keine Vergleichsmieten vor.`,
    });
  }

  let shared = false;
  if (values.share) {
    // Checked before writing: the map only shows approved rows, but junk
    // still costs a human the time to reject it.
    const pricePerSqm = monthlyRent / sizeSqm;
    if (!isPlausibleRentPerSqm(pricePerSqm)) {
      return fail({
        share: `Das ergibt ${pricePerSqm.toLocaleString("de-DE", {
          maximumFractionDigits: 2,
        })} € pro m². Für einen Beitrag zur Karte erwarten wir ${
          PLAUSIBLE_RENT_PER_SQM.min
        }–${PLAUSIBLE_RENT_PER_SQM.max} € pro m². Bitte Wohnfläche und Kaltmiete prüfen — oder das Häkchen entfernen, dann rechnen wir dir das Ergebnis trotzdem aus.`,
      });
    }
    try {
      await submitCrowdsourcedRent({
        districtId: district.parentDistrictId,
        sizeSqm,
        monthlyRentEur: monthlyRent,
        buildingAgeBracket: buildingYear == null ? null : buildingYearToBracket(buildingYear),
      });
      shared = true;
    } catch (e) {
      // Opt-in and best-effort: a failure here must not cost the verdict.
      console.error("[check] crowdsourced submission failed", e);
    }
  }

  return {
    status: "success",
    result: {
      city: cityId,
      checkedAt: new Date().toISOString(),
      address,
      displayName: place.displayName,
      sizeSqm,
      monthlyRent,
      buildingYear,
      district: {
        name: district.parentDistrictName,
        part:
          district.districtLevel === "ortsteil" && district.districtName !== district.parentDistrictName
            ? district.districtName
            : null,
      },
      location: comparison.location,
      market: {
        label: market.label,
        sub: market.sub,
        source: market.source,
        assessment: assessFairness(monthlyRent, sizeSqm, market.value, market.yardstick),
      },
      paid: comparison.paid,
      mietspiegel:
        comparison.reference && buildingYear != null
          ? assessMietspiegel(monthlyRent, sizeSqm, comparison.reference, buildingYear)
          : null,
      mietspiegelGap: comparison.gap,
      shared,
    },
  };
}
