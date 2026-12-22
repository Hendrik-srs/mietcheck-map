/**
 * Ingestion: Regensburg — districts and the rents people actually pay
 *
 * Sources
 *   1. Stadtbezirke + Unterbezirke, Stadt Regensburg (WFS, CC BY 4.0)
 *      https://open.bydata.de/datasets/stadtbezirke-der-stadt-regensburg
 *   2. Zensus 2022, average net cold rent and number of rented flats on the
 *      100 m grid, Statistische Ämter des Bundes und der Länder
 *      (dl-de/by-2-0)
 *   3. Asking rents per county, BBSR, published in the Deutschlandatlas
 *      (reuse permitted with attribution)
 *
 * The census publishes rents per 100 m cell, not per district. Each cell is
 * assigned to the district its centre falls into, and the district value is
 * the mean of its cells weighted by the number of rented flats — so a block
 * of 200 flats counts 200 times as much as a single house.
 *
 * Besides the database rows it writes `src/lib/data/regensburg.json`: the
 * raw cells, which draw the grid picture on the city page, and the two
 * city-wide figures that belong to no district.
 *
 * Run with:
 *   npm run ingest:regensburg               # writes to the database
 *   npm run ingest:regensburg -- --dry-run  # computes and prints only
 *
 * Idempotent: districts are keyed by (city, name, level), rents by
 * (source, district, period, metric).
 */

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import ExcelJS from "exceljs";

import { laeaToLonLat, lonLatToLaea, utm32ToLonLat, type LonLat } from "../../src/lib/projections";

const DRY_RUN = process.argv.includes("--dry-run");
const CITY_ID = "regensburg";
const CENTER: LonLat = [12.0974, 49.0134];

const WFS =
  "https://mapservice.regensburg.de/cgi-bin/mapserv?map=/data/ows/maps/kleingliederung_wfs.map" +
  "&SERVICE=WFS&VERSION=1.0.0&REQUEST=GetFeature&outputformat=csv&TYPENAME=";
const ZENSUS_ZIP =
  "https://www.destatis.de/static/DE/zensus/gitterdaten/Durchschnittliche_Nettokaltmiete_und_Anzahl_der_Wohnungen.zip";
const ZENSUS_DATE = "2022-05-15";
const ATLAS_XLSX =
  "https://www.deutschlandatlas.bund.de/fileadmin/Downloaddateien/Open_Data/Deutschlandatlas_Daten.xlsx";
/** Official county key of the city of Regensburg (the rural county is 09375). */
const COUNTY_KEY = "9362000";

const FACTS_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../src/lib/data/regensburg.json",
);

const SOURCES = [
  {
    id: "regensburg_stadtbezirke",
    name: "Stadtbezirke und Unterbezirke Regensburg",
    publisher: "Stadt Regensburg",
    source_url: "https://open.bydata.de/datasets/stadtbezirke-der-stadt-regensburg",
    license: "CC BY 4.0",
    source_type: "open_data" as const,
    reference_date: "2026-01-19",
    notes: "18 Stadtbezirke und 37 Unterbezirke, abgerufen über den WFS der Stadt Regensburg.",
  },
  {
    id: "zensus_2022_nettokaltmiete",
    name: "Zensus 2022 – Nettokaltmiete im 100-m-Gitter",
    publisher: "Statistische Ämter des Bundes und der Länder",
    source_url: "https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Zensus2022/_inhalt.html",
    license: "dl-de/by-2-0",
    source_type: "destatis" as const,
    reference_date: ZENSUS_DATE,
    notes:
      "Tatsächlich gezahlte Nettokaltmieten vermieteter Wohnungen am 15.05.2022. Eigene Berechnung: Bezirkswerte als mit der Wohnungszahl gewichtetes Mittel der 100-m-Zellen.",
  },
  {
    id: "deutschlandatlas_angebotsmieten",
    name: "Deutschlandatlas – Angebotsmieten",
    publisher: "BBSR-Wohnungsmarktbeobachtung, IDN ImmoDaten GmbH",
    source_url: "https://www.deutschlandatlas.bund.de/DE/Karten/Wie-wir-wohnen/040-Mieten.html",
    license: "Weiterverwendung mit Quellenangabe gestattet (© BMWSB)",
    source_type: "bbsr" as const,
    reference_date: "2025-12-31",
    notes:
      "Durchschnittliche Wiedervermietungsmieten inserierter Wohnungen (nettokalt) je Kreis und kreisfreier Stadt. Genutzt als stadtweiter Marktwert für Regensburg.",
  },
  {
    id: "regensburg_mietspiegel_2026",
    name: "Mietspiegel Regensburg 2026",
    publisher: "Stadt Regensburg, Amt für Stadtentwicklung",
    source_url:
      "https://www.regensburg.de/fm/RBG_INTER1S_VM.a.253.de/r_upload/mietspiegel-2026.pdf",
    license: "Amtliches Werk – gemeinfrei (§5 UrhG)",
    source_type: "mietspiegel" as const,
    reference_date: "2025-08-01",
    notes:
      "Qualifizierter Mietspiegel, gültig ab 01.03.2026. Regressionsmodell: Basismiete nach Wohnfläche plus Zu- und Abschläge für Baujahr, Lage und Ausstattung, Spanne ±16 %.",
  },
];

type Ring = LonLat[];

interface Area {
  name: string;
  /** Two-digit Stadtbezirk number, shared by a district and its parts. */
  sbz: string;
  polygons: Ring[][];
}

interface Cell {
  lon: number;
  lat: number;
  /** Column/row on the census grid, in 100 m steps. */
  col: number;
  row: number;
  rent: number;
  flats: number;
}

// ── Geometry ───────────────────────────────────────────────────────────────

/** Splits one CSV line, honouring double quotes. */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) {
      out.push(current);
      current = "";
    } else current += ch;
  }
  out.push(current);
  return out;
}

/** POLYGON / MULTIPOLYGON in UTM metres → lon/lat rings per polygon. */
function parseWkt(wkt: string): Ring[][] {
  const body = wkt.slice(wkt.indexOf("("));
  const polygonTexts = wkt.startsWith("MULTI")
    ? body.slice(1, -1).split(/\)\)\s*,\s*\(\(/)
    : [body];
  return polygonTexts.map((text) =>
    text
      .replace(/^[\s(]+|[\s)]+$/g, "")
      .split(/\)\s*,\s*\(/)
      .map((ring) =>
        ring.split(",").map((pair) => {
          const [x, y] = pair.trim().split(/\s+/).map(Number);
          const [lon, lat] = utm32ToLonLat(x, y);
          // Six decimals are about 10 cm — finer than the survey itself.
          return [Number(lon.toFixed(6)), Number(lat.toFixed(6))] as LonLat;
        }),
      ),
  );
}

async function fetchAreas(typeName: string): Promise<Area[]> {
  const res = await fetch(WFS + typeName);
  if (!res.ok) throw new Error(`WFS ${typeName}: HTTP ${res.status}`);
  const [header, ...lines] = (await res.text()).trim().split(/\r?\n/);
  const columns = splitCsv(header);
  const at = (cells: string[], name: string) => cells[columns.indexOf(name)];
  return lines.map((line) => {
    const cells = splitCsv(line);
    return {
      name: at(cells, "Name").trim().replace(/\s+-\s+/g, "–"),
      sbz: at(cells, "SBZ"),
      polygons: parseWkt(at(cells, "WKT")),
    };
  });
}

function contains(area: Area, lon: number, lat: number): boolean {
  let inside = false;
  for (const polygon of area.polygons) {
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
          inside = !inside;
        }
      }
    }
  }
  return inside;
}

const toGeoJson = (area: Area) =>
  JSON.stringify({ type: "MultiPolygon", coordinates: area.polygons });

// ── Census ─────────────────────────────────────────────────────────────────

/** Streams the 100 m table out of the archive and keeps cells near the city. */
async function fetchCells(): Promise<Cell[]> {
  const res = await fetch(ZENSUS_ZIP);
  if (!res.ok) throw new Error(`Zensus archive: HTTP ${res.status}`);
  const dir = mkdtempSync(join(tmpdir(), "zensus-"));
  try {
    const archive = join(dir, "zensus.zip");
    writeFileSync(archive, Buffer.from(await res.arrayBuffer()));

    const [cx, cy] = lonLatToLaea(...CENTER);
    const unzip = spawn("unzip", ["-p", archive, "*100m-Gitter.csv"]);
    const cells: Cell[] = [];
    let columns: string[] | null = null;
    for await (const line of createInterface({ input: unzip.stdout })) {
      const parts = line.replace(/^﻿/, "").split(";");
      if (!columns) {
        columns = parts;
        continue;
      }
      const x = Number(parts[columns.indexOf("x_mp_100m")]);
      const y = Number(parts[columns.indexOf("y_mp_100m")]);
      if (Math.abs(x - cx) > 12000 || Math.abs(y - cy) > 12000) continue;
      const rent = Number(parts[columns.indexOf("durchschnMieteQM")]?.replace(",", "."));
      const flats = Number(parts[columns.indexOf("AnzahlWohnungen")]);
      if (!(rent > 0) || !(flats > 0)) continue;
      const [lon, lat] = laeaToLonLat(x, y);
      cells.push({ lon, lat, col: Math.round((x - 50) / 100), row: Math.round((y - 50) / 100), rent, flats });
    }
    if (!columns) throw new Error("Zensus archive: 100 m table not found");
    return cells;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** City-wide asking rent and the year it refers to, from the atlas workbook. */
async function fetchAskingRent(): Promise<{ value: number; year: number }> {
  const res = await fetch(ATLAS_XLSX);
  if (!res.ok) throw new Error(`Deutschlandatlas: HTTP ${res.status}`);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await res.arrayBuffer());
  // Sheet names carry the territorial status and change every year, so the
  // column is found by its indicator id instead.
  for (const sheet of workbook.worksheets) {
    for (let r = 1; r <= 8; r++) {
      let column = 0;
      let heading = "";
      sheet.getRow(r).eachCell((cell, i) => {
        if (/Indikatorkürzel: preis_miet\b/.test(cell.text)) {
          column = i;
          heading = cell.text;
        }
      });
      if (!column) continue;
      const year = Number(heading.match(/im Jahr (\d{4})/)?.[1]);
      let value = NaN;
      sheet.eachRow((row) => {
        if (row.getCell(1).text === COUNTY_KEY) value = Number(row.getCell(column).value);
      });
      if (!(value > 0) || !year) throw new Error("Deutschlandatlas: Regensburg row not readable");
      return { value: Number(value.toFixed(2)), year };
    }
  }
  throw new Error("Deutschlandatlas: indicator preis_miet not found");
}

/** Flat-weighted mean rent of the cells whose centre lies in the area. */
function rentOf(area: Area, cells: Cell[]) {
  let sum = 0;
  let flats = 0;
  let count = 0;
  for (const cell of cells) {
    if (!contains(area, cell.lon, cell.lat)) continue;
    sum += cell.rent * cell.flats;
    flats += cell.flats;
    count += 1;
  }
  return { mean: flats > 0 ? sum / flats : null, flats, cells: count };
}

// ── Database ───────────────────────────────────────────────────────────────

async function rpc<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

async function main() {
  console.log("Fetching districts …");
  const [districts, parts] = await Promise.all([
    fetchAreas("kleingliederung"),
    fetchAreas("stat_kleingliederung_ub"),
  ]);
  console.log(`  -> ${districts.length} Stadtbezirke, ${parts.length} Unterbezirke`);
  if (districts.length !== 18) throw new Error(`Expected 18 Stadtbezirke, got ${districts.length}`);

  console.log("Fetching census grid …");
  const nearby = await fetchCells();
  const cells = nearby.filter((c) => districts.some((d) => contains(d, c.lon, c.lat)));
  const flats = cells.reduce((n, c) => n + c.flats, 0);
  const cityMean = cells.reduce((s, c) => s + c.rent * c.flats, 0) / flats;
  console.log(`  -> ${cells.length} cells, ${flats} rented flats, city mean ${cityMean.toFixed(2)} €/m²`);

  const askingRent = await fetchAskingRent();
  console.log(`  -> asking rent ${askingRent.year}: ${askingRent.value} €/m²`);

  const rents = new Map(districts.map((d) => [d.sbz, rentOf(d, cells)]));
  for (const d of districts) {
    const r = rents.get(d.sbz)!;
    console.log(
      `  ${d.sbz} ${d.name.padEnd(42)} ${r.mean?.toFixed(2) ?? "–"} €/m²  (${r.flats} Wohnungen, ${r.cells} Zellen)`,
    );
  }

  if (DRY_RUN) {
    console.log("\nDry run: nothing written.");
    return;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in environment.");
  }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // Grid picture: columns/rows relative to the south-west corner, so the
  // file stays small and needs no projection at render time.
  const minCol = Math.min(...cells.map((c) => c.col));
  const minRow = Math.min(...cells.map((c) => c.row));
  writeFileSync(
    FACTS_PATH,
    JSON.stringify({
      askingRent,
      paidRent: { value: Number(cityMean.toFixed(2)), year: Number(ZENSUS_DATE.slice(0, 4)), flats },
      cols: Math.max(...cells.map((c) => c.col)) - minCol + 1,
      rows: Math.max(...cells.map((c) => c.row)) - minRow + 1,
      // Lets the page place landmarks on the same grid.
      origin: { col: minCol, row: minRow },
      cells: cells.map((c) => [c.col - minCol, c.row - minRow, c.rent, c.flats]),
    }) + "\n",
  );
  console.log(`Wrote ${FACTS_PATH}`);

  // The Mietspiegel is registered here but not read by this script, so its
  // date stays what it was.
  const fetched_at = new Date().toISOString();
  const [read, registered] = [
    SOURCES.filter((s) => s.source_type !== "mietspiegel").map((s) => ({ ...s, fetched_at })),
    SOURCES.filter((s) => s.source_type === "mietspiegel"),
  ];
  for (const rows of [read, registered]) {
    const { error } = await db.from("data_sources").upsert(rows, { onConflict: "id" });
    if (error) throw error;
  }

  await rpc(db, "upsert_city", {
    p_id: CITY_ID,
    p_name: "Regensburg",
    p_state: "Bayern",
    p_centroid_lon: CENTER[0],
    p_centroid_lat: CENTER[1],
  });

  const idBySbz = new Map<string, string>();
  for (const d of districts) {
    const id = await rpc<string>(db, "upsert_district", {
      p_city_id: CITY_ID,
      p_name: d.name,
      p_level: "bezirk",
      p_geometry_geojson: toGeoJson(d),
    });
    idBySbz.set(d.sbz, id);
    const r = rents.get(d.sbz)!;
    if (r.mean == null) continue;
    await rpc(db, "upsert_rent_data_point", {
      p_source_id: "zensus_2022_nettokaltmiete",
      p_district_id: id,
      p_period_start: ZENSUS_DATE,
      p_period_end: ZENSUS_DATE,
      p_metric: "nettokaltmiete_eur_per_sqm",
      p_value_median: Number(r.mean.toFixed(2)),
      p_sample_size: r.flats,
      p_notes: `Wohnungsgewichtetes Mittel aus ${r.cells} Zensus-Zellen (100 m)`,
    });
  }
  for (const part of parts) {
    await rpc(db, "upsert_district", {
      p_city_id: CITY_ID,
      p_name: part.name,
      p_level: "ortsteil",
      p_geometry_geojson: toGeoJson(part),
      p_parent_id: idBySbz.get(part.sbz) ?? null,
    });
  }
  console.log(`\nDone. ${districts.length} Stadtbezirke, ${parts.length} Unterbezirke, ${rents.size} rent values.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
