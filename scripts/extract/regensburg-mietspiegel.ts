/**
 * Extracts table 1 (base rent by floor area) of the Regensburg Mietspiegel.
 *
 *   npx tsx scripts/extract/regensburg-mietspiegel.ts <path-to-pdf>
 *
 * Needs `pdftotext` (poppler). Tables 2–8 are short lists of percentages and
 * live as code in `src/lib/mietspiegel/regensburg.ts`; this one has 141
 * values in four columns, which is where copying by hand goes wrong.
 *
 * Source: https://www.regensburg.de (official work, §5 UrhG)
 */

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MIN = 20;
const MAX = 160;
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../src/lib/mietspiegel/regensburg-2026.json",
);

const pdf = process.argv[2];
if (!pdf) throw new Error("Usage: tsx scripts/extract/regensburg-mietspiegel.ts <path-to-pdf>");
const text = execFileSync("pdftotext", ["-layout", pdf, "-"], {
  encoding: "utf8",
  maxBuffer: 32 * 1024 * 1024,
});

const start = text.lastIndexOf("Tabelle 1: Basismiete");
const end = text.indexOf("Tabelle 2: Zu- und Abschläge", start);
if (start < 0 || end < 0) throw new Error("Table 1 not found");

const bySize = new Map<number, number>();
for (const [, size, rent] of text.slice(start, end).matchAll(/\b(\d{2,3})\s+(\d{1,2},\d{2})\b/g)) {
  bySize.set(Number(size), Number(rent.replace(",", ".")));
}

const baseRent: number[] = [];
for (let size = MIN; size <= MAX; size++) {
  const rent = bySize.get(size);
  if (rent == null) throw new Error(`No base rent for ${size} m²`);
  const previous = baseRent[baseRent.length - 1];
  // Neighbouring sizes differ by cents; a jump means two columns got mixed.
  if (previous != null && Math.abs(rent - previous) > 0.8) {
    throw new Error(`Implausible jump at ${size} m²: ${previous} → ${rent}`);
  }
  baseRent.push(rent);
}

writeFileSync(OUT, `${JSON.stringify({ minSqm: MIN, maxSqm: MAX, baseRent })}\n`);
console.log(`Wrote ${baseRent.length} base rents to ${OUT}`);
