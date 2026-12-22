/**
 * Looks for newer editions of the sources we use.
 *
 *   node scripts/drift-check.mjs
 *
 * Lesson behind the design: the first version of this check probed guessed
 * PDF URLs and stayed green for six months while Berlin's Mietspiegel 2026
 * replaced the one we were showing. A 404 can mean "not published yet" or
 * "you are looking in the wrong place", and it could not tell them apart.
 *
 * So every probe must first find the edition we already use. If it can't,
 * the probe itself is broken and the run fails loudly.
 *
 * Prints a report; in GitHub Actions it also sets `drift` and `notes`.
 * Exit code 1 means a probe is broken, not that something new exists.
 */

import { appendFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const HEADERS = { "User-Agent": "open-data-drift-check/1.0" };
const TIMEOUT_MS = 30_000;

/** "Too many requests" or a hiccup says nothing about the source: ask again. */
const RETRY_AFTER_MS = [5_000, 30_000];

async function get(url) {
  for (const wait of [...RETRY_AFTER_MS, null]) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (wait == null || (res.status !== 429 && res.status < 500)) return res;
      await res.body?.cancel();
    } catch (error) {
      if (wait == null) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

async function exists(url) {
  const res = await get(url);
  await res.body?.cancel();
  // Only a definite "not there" counts as one.
  if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
  return res.ok;
}

/** Years for which a URL pattern resolves, probed around the current one. */
async function publishedYears(urlFor, current, ahead = 2) {
  const years = [];
  for (let year = current; year <= current + ahead; year++) {
    if (await exists(urlFor(year))) years.push(year);
  }
  return years;
}

/** Years named in the titles of Berlin's open-data register. */
async function berlinMietspiegelYears() {
  const url = new URL("https://datenregister.berlin.de/api/3/action/package_search");
  url.searchParams.set("q", "Wohnlagen nach Adressen zum Berliner Mietspiegel");
  url.searchParams.set("rows", "100");
  const res = await get(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  return body.result.results.flatMap((d) => {
    const year = d.title.match(/Wohnlagen nach Adressen zum Berliner Mietspiegel (\d{4})/)?.[1];
    return year ? [Number(year)] : [];
  });
}

const PROBES = [
  {
    name: "Berliner Mietspiegel",
    current: 2026,
    years: berlinMietspiegelYears,
    todo: "`scripts/extract/berlin-mietspiegel.ts` mit dem neuen PDF laufen lassen, `scripts/ingest/berlin-wohnlagen.ts` auf den neuen WFS umstellen.",
  },
  {
    name: "IBB Wohnungsmarktbericht",
    current: 2025,
    years: () =>
      publishedYears(
        (y) => `https://www.ibb.de/de/ueber-uns/publikationen/wohnungsmarktbericht/${y}.html`,
        2025,
      ),
    todo: "XLSX-Link in `scripts/ingest/berlin-ibb.ts` aktualisieren.",
  },
  {
    name: "Mietspiegel Regensburg",
    current: 2026,
    years: () =>
      publishedYears(
        (y) => `https://www.regensburg.de/fm/RBG_INTER1S_VM.a.253.de/r_upload/mietspiegel-${y}.pdf`,
        2026,
      ),
    todo: "`scripts/extract/regensburg-mietspiegel.ts` laufen lassen und die Prozentwerte in `src/lib/mietspiegel/regensburg.ts` abgleichen.",
  },
];

const news = [];
const broken = [];

for (const probe of PROBES) {
  try {
    const years = await probe.years();
    if (!years.includes(probe.current)) {
      broken.push(`${probe.name}: findet die aktuell genutzte Ausgabe ${probe.current} nicht mehr`);
      continue;
    }
    const newer = years.filter((y) => y > probe.current);
    if (newer.length > 0) {
      news.push(`- **${probe.name} ${Math.max(...newer)}** ist da (wir nutzen ${probe.current}). ${probe.todo}`);
    }
    console.log(`✓ ${probe.name}: aktuell ${probe.current}${newer.length ? `, neu ${newer.join(", ")}` : ""}`);
  } catch (error) {
    broken.push(`${probe.name}: ${error instanceof Error ? error.message : error}`);
  }
}

if (process.env.GITHUB_OUTPUT) {
  const marker = `EOF_${randomUUID()}`;
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `drift=${news.length > 0}\nnotes<<${marker}\n${news.join("\n")}\n${marker}\n`,
  );
}
if (news.length > 0) console.log(`\nNeue Ausgaben:\n${news.join("\n")}`);
if (broken.length > 0) {
  console.error(`\nPrüfung defekt:\n${broken.map((b) => `- ${b}`).join("\n")}`);
  process.exitCode = 1;
}
