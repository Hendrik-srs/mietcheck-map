/**
 * Extracts the Berlin Mietspiegel table from the official PDF.
 *
 *   npx tsx scripts/extract/berlin-mietspiegel.ts <path-to-pdf>
 *
 * Needs `pdftotext` (poppler). The result is checked in as
 * `src/lib/mietspiegel/berlin-2026.json`, so the app never parses PDFs and
 * every number change shows up in a diff. The script refuses to write a
 * table with gaps: rows must be numbered without holes, and within each
 * building-age group the floor-area classes must join up seamlessly.
 *
 * Source: https://mietspiegel.berlin.de (official work, §5 UrhG)
 */

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { BerlinRow } from "../../src/lib/mietspiegel/berlin";

const EXPECTED_ROWS = 189;
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../src/lib/mietspiegel/berlin-2026.json",
);

const SECTION = /^\s*9\.\d Mietspiegeltabelle \d{4} – (einfache|mittlere|gute) Wohnlage/;
const ROW = new RegExp(
  [
    String.raw`^\s*(\d{1,3})\s+`, // row number
    String.raw`(?:([Bb]is \d{4}|\d{4} bis \d{4}(?: (?:West|Ost))?)\*{0,2}\s+)?`, // building age, first row of a group only
    String.raw`(alle Wohnflächen|ab\s+\d+ m²|(?:\d+ m²\s+)?bis unter\s+\d+ m²)\s+`, // floor area
    String.raw`(\d+,\d\d) €\s+(\d+,\d\d) €\s+(\d+,\d\d) €\s*$`,
  ].join(""),
);

const num = (s: string) => Number(s.replace(",", "."));

function parseAge(label: string) {
  const years = label.match(/\d{4}/g)!.map(Number);
  return {
    baujahr: label.replace(/^Bis/, "bis").replace(/ (West|Ost)$/, ""),
    from: years.length === 2 ? years[0] : null,
    to: years[years.length - 1],
    seite: /West$/.test(label) ? ("west" as const) : /Ost$/.test(label) ? ("ost" as const) : null,
  };
}

function parseSize(label: string) {
  if (label.startsWith("alle")) return { minSqm: null, maxSqm: null };
  const sizes = label.match(/\d+(?= m²)/g)!.map(Number);
  if (label.startsWith("ab")) return { minSqm: sizes[0], maxSqm: null };
  return sizes.length === 2
    ? { minSqm: sizes[0], maxSqm: sizes[1] }
    : { minSqm: null, maxSqm: sizes[0] };
}

const pdf = process.argv[2];
if (!pdf) throw new Error("Usage: tsx scripts/extract/berlin-mietspiegel.ts <path-to-pdf>");
const text = execFileSync("pdftotext", ["-layout", pdf, "-"], {
  encoding: "utf8",
  maxBuffer: 32 * 1024 * 1024,
});

const LAGE = { einfache: "einfach", mittlere: "mittel", gute: "gut" } as const;
const rows: BerlinRow[] = [];
let wohnlage: BerlinRow["wohnlage"] | null = null;
let age: ReturnType<typeof parseAge> | null = null;

for (const line of text.split("\n")) {
  const section = line.match(SECTION);
  if (section) wohnlage = LAGE[section[1] as keyof typeof LAGE];
  const match = line.match(ROW);
  if (!match || !wohnlage) continue;
  const [, zeile, ageLabel, sizeLabel, lower, mean, upper] = match;
  if (ageLabel) age = parseAge(ageLabel);
  if (!age) throw new Error(`Row ${zeile} has no building age`);
  rows.push({
    zeile: Number(zeile),
    wohnlage,
    ...age,
    ...parseSize(sizeLabel),
    lower: num(lower),
    mean: num(mean),
    upper: num(upper),
  });
}

// ── Checks: a silently skipped row would give someone a wrong answer. ──────
rows.forEach((row, i) => {
  if (row.zeile !== i + 1) throw new Error(`Expected row ${i + 1}, found ${row.zeile}`);
  if (!(row.lower < row.mean && row.mean < row.upper)) {
    throw new Error(`Row ${row.zeile}: lower < mean < upper violated`);
  }
  const next = rows[i + 1];
  const sameGroup =
    next && next.wohnlage === row.wohnlage && next.baujahr === row.baujahr && next.seite === row.seite;
  if (sameGroup && next.minSqm !== row.maxSqm) {
    throw new Error(`Rows ${row.zeile}/${next.zeile}: floor-area gap ${row.maxSqm} → ${next.minSqm}`);
  }
  if (!sameGroup && row.maxSqm !== null) {
    throw new Error(`Row ${row.zeile}: last class of its group is not open-ended`);
  }
});
if (rows.length !== EXPECTED_ROWS) {
  throw new Error(`Expected ${EXPECTED_ROWS} rows, got ${rows.length}`);
}

writeFileSync(OUT, `[\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n]\n`);
console.log(`Wrote ${rows.length} rows to ${OUT}`);
