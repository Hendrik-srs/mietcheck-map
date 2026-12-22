/**
 * Lighthouse on every page type, phone profile, with minimum scores.
 *
 *   node scripts/lighthouse.mjs [baseUrl] [runs]
 *
 * Takes the median of several runs, because a single one swings by dozens of
 * points: on the same page the very first measurement once said 54 and the
 * next three 84. Prints a table, adds it to the GitHub job summary, and exits
 * with 1 if a page falls below its minimum.
 *
 * CHROME_PATH picks the browser binary.
 */

import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = (process.argv[2] ?? "https://mietcheck-map.vercel.app").replace(/\/$/, "");
const runs = Number(process.argv[3] ?? 3);
const LIGHTHOUSE = "lighthouse@13.7.0";

/**
 * The map draws WebGL, which CI machines without a GPU do in software; its
 * performance floor only catches a collapse there.
 */
const PAGES = [
  { path: "/", performance: 90 },
  { path: "/check", performance: 90 },
  { path: "/regensburg", performance: 90 },
  { path: "/bezirke", performance: 90 },
  { path: "/bezirk/neukoelln", performance: 90 },
  { path: "/quellen", performance: 90 },
  { path: "/projekt", performance: 90 },
  { path: "/karte", performance: 50 },
];
const MINIMUM = { accessibility: 100, "best-practices": 95, seo: 100 };
const CATEGORIES = ["performance", ...Object.keys(MINIMUM)];

/** A red run should say why, not just that. */
function explain(report, run) {
  for (const id of Object.keys(MINIMUM)) {
    for (const { id: audit, weight } of report.categories[id].auditRefs) {
      const { score, title, details } = report.audits[audit];
      if (!weight || score == null || score >= 0.9) continue;
      console.log(`  Lauf ${run + 1}: ${audit} — ${title}`);
      for (const { node } of (details?.items ?? []).slice(0, 5)) {
        if (node) console.log(`    ${node.snippet}\n    ${node.explanation?.replace(/\s+/g, " ") ?? ""}`);
      }
    }
  }
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const dir = mkdtempSync(join(tmpdir(), "lighthouse-"));
const rows = [];
let failed = false;

try {
  for (const page of PAGES) {
    const reports = [];
    for (let i = 0; i < runs; i++) {
      const out = join(dir, `${rows.length}-${i}.json`);
      execFileSync(
        "npx",
        [
          "--yes",
          LIGHTHOUSE,
          base + page.path,
          "--quiet",
          "--output=json",
          `--output-path=${out}`,
          `--only-categories=${CATEGORIES.join(",")}`,
          // Without a GPU, Chrome offers no WebGL unless told to draw it in
          // software, and the map's page would be judged by its fallback.
          "--chrome-flags=--headless=new --no-sandbox --enable-unsafe-swiftshader",
        ],
        { stdio: ["ignore", "ignore", "inherit"] },
      );
      reports.push(JSON.parse(readFileSync(out, "utf8")));
    }
    const minimum = { ...MINIMUM, performance: page.performance };
    const scores = CATEGORIES.map((id) => {
      const score = Math.round(median(reports.map((r) => r.categories[id].score ?? 0)) * 100);
      const ok = score >= minimum[id];
      if (!ok) failed = true;
      return `${score}${ok ? "" : ` ✗ (min. ${minimum[id]})`}`;
    });
    const lcp = median(reports.map((r) => r.audits["largest-contentful-paint"].numericValue)) / 1000;
    rows.push([page.path, ...scores, `${lcp.toFixed(1)} s`]);
    console.log(page.path.padEnd(20), scores.join("  "), `LCP ${lcp.toFixed(1)} s`);
    if (scores.some((s) => s.includes("✗"))) reports.forEach(explain);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const table = [
    ["Seite", "Performance", "Barrierefreiheit", "Best Practices", "SEO", "LCP"],
    Array(6).fill("---"),
    ...rows,
  ];
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Lighthouse (Handy-Profil, Median aus ${runs})\n\n${table.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`,
  );
}
process.exitCode = failed ? 1 : 0;
