# MietCheck Map

**English** · [Deutsch](README.de.md)

> **Is your rent fair?** Type in an address in Berlin or Regensburg and see how the
> rent compares with the official rent index and the market. Built only from official,
> openly licensed data — no scraping, every figure linked to its source.

**Live:** [mietcheck-map.vercel.app](https://mietcheck-map.vercel.app) (in German) ·
[How it works](https://mietcheck-map.vercel.app/projekt) ·
[Video, 35 s](public/demo.mp4)

[![CI](https://github.com/Hendrik-srs/mietcheck-map/actions/workflows/ci.yml/badge.svg)](https://github.com/Hendrik-srs/mietcheck-map/actions/workflows/ci.yml)
[![Live tests](https://github.com/Hendrik-srs/mietcheck-map/actions/workflows/live.yml/badge.svg)](https://github.com/Hendrik-srs/mietcheck-map/actions/workflows/live.yml)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)](https://www.typescriptlang.org/)
[![PostGIS](https://img.shields.io/badge/Supabase-Postgres%20%2B%20PostGIS-3ECF8E)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

![Demo: Berlin's rents from 2012 to 2025, the rent check, the interactive map and Regensburg's 100 m grid](docs/demo.gif)

## What it does

A German *Mietspiegel* is a city's official index of customary rents. It decides
whether a landlord may raise a rent, and how much a new lease may cost under the
*Mietpreisbremse* (rent cap). It is also a PDF full of tables. MietCheck does the
lookup for you.

| | |
|---|---|
| **Rent check** | Address, floor area and rent in; verdict out. The app finds the district and official location class, applies the 2026 Mietspiegel — optionally with the flat's features — and shows every step of the calculation. One click fills in an example, another saves the result as a PDF. |
| **Berlin, 2012–2025** | Animated timeline of asking rents in all 12 districts, with a ranking that re-sorts itself as the years pass, and a page per district. |
| **Regensburg, 100 m grid** | What tenants actually pay, drawn from 2,065 census cells, plus the rent index as an interactive model with sliders. |
| **Interactive map** | From a view of Germany down to single districts, with timeline, ranking, tooltips and a detail panel that becomes a bottom sheet on phones. |
| **Sources** | Every dataset with licence, reference date and link, listed straight from the database. |

<table>
  <tr>
    <td><img src="docs/screenshots/regensburg.jpg" alt="Regensburg page in dark mode with the census grid" /></td>
    <td><img src="docs/screenshots/check.jpg" alt="Result of the rent check" /></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/karte.jpg" alt="Interactive map with ranking and detail panel" /></td>
    <td><img src="docs/screenshots/labor.jpg" alt="Interactive rent index model with sliders" /></td>
  </tr>
</table>

## Engineering notes

**Two cities, two methods, one interface.** Berlin publishes a table (location × age ×
size, 189 rows), Regensburg a regression model (base rent plus percentages). Both are
pure functions that return the same `RentReference`, so scoring and result page know
nothing about the city. The tests reproduce the worked examples printed in both
publications to the cent.

**PDF tables that can't go wrong silently.** Scripts extract the tables and refuse to
write a result with a missing row, a gap between size classes or a mean outside its
range. The output is checked in, so every changed number shows up in a diff.

**Checks that check themselves.** A daily job looks for new editions of the sources. Its
first version guessed URLs, got a 404 every day and reported "nothing new" while Berlin
replaced its Mietspiegel. Now each probe must first find the edition already in use, and
fails loudly if it can't.

**No guessing at addresses.** A geocoder always returns its best guess: a typo in the
street once moved number 100 to number 255. A hit now has to show the same street and house
number, and an address that exists several times is asked back. With a postcode the check
uses Berlin's official address list from its own database and no geocoder at all.

**PostGIS where it belongs.** Point-in-polygon for the district, nearest neighbour over a
GiST index for the closest of more than 400,000 classified addresses, topology-preserving
simplification for the map.

**Small payloads.** The map's data for Berlin went from 250 KB inside the page to an
18 KB static file. The 2,065 census cells are one SVG with a path per colour instead of
2,065 `<rect>`s.

**Animation without re-rendering.** The map timeline writes interpolated values into
MapLibre feature state and the GPU recolours; the hero animation paints its SVG directly.
React renders once per year, not once per frame.

**Static first.** Every page and the map data are prerendered and refreshed in the
background. Only the check itself and the address search run on demand.

**Still works when something doesn't.** With the tile server blocked the map draws its
districts without streets; without WebGL it points to the same data as pages; the example
check needs no geocoder; text typed before the scripts have loaded survives. Each of these
is a test.

**Privacy by design.** The address search runs through the app's own server, so a
visitor's IP never reaches the geocoder. Addresses are not stored.

### Quality

| | |
|---|---|
| Unit tests | 111 (Vitest): scoring rules, both rent indices, address matching, number input, projections, timeline |
| Browser tests | 51 scenarios in Chrome, most of them also in Firefox, Safari and on phones (Playwright) |
| Accessibility | every page scanned for WCAG 2.1 AA in light and dark (axe) |
| Lighthouse (phone) | 100 for accessibility, best practices and SEO on every page; performance 92–99, on the WebGL map 63 |

Measured on 7 December 2026 as the median of three runs on GitHub's machines. They have
no GPU, which is what holds the map back there.

Lighthouse and browser tests run against the deployed site as soon as Vercel reports a
new version: [latest runs](https://github.com/Hendrik-srs/mietcheck-map/actions/workflows/live.yml).

## Architecture

```mermaid
flowchart LR
  subgraph Q[Official sources]
    MS[Rent indices 2026<br/>PDF]
    WFS[City geodata<br/>WFS]
    ZEN[Census 2022<br/>100 m grid]
    XLS[IBB · BBSR<br/>XLSX]
  end
  subgraph GA[GitHub Actions]
    ING[Import<br/>monthly · idempotent]
    DRIFT[New editions?<br/>daily]
    LIVE[Browser tests + Lighthouse<br/>after each deployment]
  end
  DB[(Supabase<br/>Postgres + PostGIS)]
  subgraph V[Next.js 16 on Vercel]
    SSG[Static pages + ISR]
    GEO[Map data<br/>static JSON]
    SA[Rent check<br/>Server Action + Zod]
    PX[Address search<br/>proxy]
  end
  WFS & ZEN & XLS --> ING --> DB
  MS -- extraction scripts --> CODE[Typed data in the repo] --> SA
  DRIFT -. watches .-> Q
  DB --> SSG & GEO & SA
  PX --> PH[(Photon geocoder)]
  V --> LIVE
```

**Stack:** Next.js 16 (App Router, Server Components, Server Actions) · React 19 ·
TypeScript · Tailwind CSS 4 · Motion · MapLibre GL · Supabase (Postgres, PostGIS, RLS) ·
Zod · Vitest · Playwright · GitHub Actions · Vercel. Running costs: none.

## Data sources

| Source | Content | Licence |
|---|---|---|
| Berliner Mietspiegel 2026 | 189 table rows and the guide for rating features | official work, § 5 UrhG |
| Mietspiegel Regensburg 2026 | regression model, 8 tables | official work, § 5 UrhG |
| Location classes, Berlin 2026 | 400,505 addresses | dl-de/zero-2-0 |
| IBB Wohnungsmarktbericht 2025 | median asking rents per district, 2012–2025 | CC BY 4.0 |
| Census 2022 | net rents and number of flats, 100 m grid | dl-de/by-2-0 |
| Deutschlandatlas (BBSR) | asking rents per county | reuse with attribution |
| City of Regensburg | 18 districts, 37 sub-districts | CC BY 4.0 |
| Geoportal Berlin | 12 districts, 96 localities | Geoportal Berlin terms of use |
| Eurostat GISCO | outlines of the federal states | attribution, © EuroGeographics |

## Run it locally

```bash
git clone https://github.com/Hendrik-srs/mietcheck-map.git
cd mietcheck-map
npm install
cp .env.example .env.local   # add your Supabase URL and keys
npm run dev                  # http://localhost:3000
```

Apply the migrations in `supabase/migrations/` in order, then fill the database with
`npm run ingest:all`.

| Command | |
|---|---|
| `npm test` | unit tests |
| `npm run build && npm run test:e2e` | browser tests against a production build |
| `npm run lighthouse` | Lighthouse on the live site |
| `npm run lint` · `npm run typecheck` | static checks |
| `npm run drift-check` | look for new editions of the sources |
| `node scripts/record-demo.mjs` | record the clip above |

```
src/
├── app/                  routes: /, /check, /karte, /regensburg, /bezirke, /bezirk/[slug], /projekt, /quellen
├── components/           landing, map, charts, regensburg, motion
└── lib/
    ├── cities.ts         everything that differs between cities
    ├── mietspiegel/      the two rent indices as data and pure functions
    ├── assess.ts         verdicts
    └── data/             database access
scripts/                  import, PDF extraction, drift check, Lighthouse, demo recording
e2e/                      browser tests
supabase/migrations/      schema, row level security, RPCs
```

Design decisions and dead ends are written down in
[docs/BUILD_EXPLANATION.md](docs/BUILD_EXPLANATION.md), next steps in
[docs/ROADMAP.md](docs/ROADMAP.md) (both in German).

## Disclaimer

MietCheck gives orientation based on official data. It is not legal advice.

## Licence

[MIT](LICENSE) for the code. The data is subject to the licences listed above.
