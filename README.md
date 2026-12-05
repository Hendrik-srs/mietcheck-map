# MietCheck Map

> **Ist deine Berliner Miete fair?** Interaktive Mietkarte und adressgenauer
> Fairness-Check gegen den amtlichen Mietspiegel — gebaut ausschließlich aus
> offiziellen, frei lizenzierten Quellen. Kein Scraping, jeder Wert belegt.

**Live:** [mietcheck-map.vercel.app](https://mietcheck-map.vercel.app)

[![CI](https://github.com/Hendrik-srs/mietcheck-map/actions/workflows/ci.yml/badge.svg)](https://github.com/Hendrik-srs/mietcheck-map/actions/workflows/ci.yml)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)](https://www.typescriptlang.org/)
[![PostGIS](https://img.shields.io/badge/Supabase-Postgres%20%2B%20PostGIS-3ECF8E)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

![Startseite mit animierter Zeitreise der Berliner Angebotsmieten 2012–2025](docs/screenshots/landing.jpg)

---

## Was die App kann

| | |
|---|---|
| **Zeitreise 2012–2025** | Animierte Choropleth-Karte: alle 12 Bezirke morphen entlang einer gemeinsamen Farbskala, während Jahr und Mittelwert hochzählen. Scrubbar, per Tastatur bedienbar, respektiert *reduced motion*. |
| **Fairness-Check** | Adresse tippen (Type-ahead), Fläche und Kaltmiete eintragen → Bezirk, Ortsteil und **amtliche Wohnlage** werden per PostGIS bestimmt, die passende **Mietspiegel-2024-Zeile** gesucht und das Ergebnis gegen Mittelwert + 10 % (Mietpreisbremse) und Marktmedian eingeordnet. Mit „Beispiel ausfüllen“ in einem Klick ausprobierbar. |
| **Interaktive Karte** | MapLibre GL mit zwei Detailstufen (Bundesländer → Bezirke), Zeitregler mit GPU-seitigem Farb-Morphing, Ranking-Leiste als *bar chart race*, Hover-Tooltips und nicht-modalem Detailpanel (Desktop seitlich, mobil als Bottom-Sheet mit Swipe-to-close). |
| **Bezirksseiten** | 12 statisch generierte SEO-Seiten mit Verlauf, Rang, berechneten Trend-Fakten, Datentabelle, JSON-LD (`Place`, `Dataset`, `BreadcrumbList`) und dynamischem Open-Graph-Bild. |
| **Transparenz** | `/quellen` listet jede Quelle direkt aus der Datenbank — mit Lizenz, Bezugsdatum und Link zur Originalveröffentlichung. |

<table>
  <tr>
    <td><img src="docs/screenshots/karte.jpg" alt="Interaktive Karte mit Ranking und Detailpanel" /></td>
    <td><img src="docs/screenshots/check.jpg" alt="Ergebnis des Fairness-Checks" /></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/entwicklung.jpg" alt="Mietentwicklung aller Bezirke mit Ranking" /></td>
    <td><img src="docs/screenshots/bezirk-dark.jpg" alt="Bezirksseite im Dark Mode" /></td>
  </tr>
</table>

## Technische Highlights

- **Geodaten-Pipeline ohne Server:** TypeScript-Ingestion (XLSX, WFS, PDF→JSON)
  läuft monatlich als GitHub Action; ein täglicher *Drift-Check* erkennt neue
  Ausgaben der Quellen und öffnet automatisch ein Issue. Alle Läufe sind
  idempotent.
- **PostGIS statt Client-Rechnerei:** Punkt-in-Polygon (`ST_Covers`) mit
  Vorrang für Ortsteile, KNN-Suche über einen GiST-Index für die nächste von
  **401.095** klassifizierten Adressen, `ST_SimplifyPreserveTopology` für die
  Übersichtsgeometrie — **~30 KB statt 1,2 MB**.
- **Statisch zuerst:** Alle öffentlichen Seiten werden vorgerendert und per ISR
  aktualisiert; der Datenbank-Client ohne Cookies hält Routen statisch. Ein
  Seitenaufruf trifft nie die Datenbank.
- **Animation ohne Re-Renders:** Die Karten-Zeitreise schreibt interpolierte
  Werte pro Frame in MapLibre-*feature state* — die GPU färbt um, das GeoJSON
  wird nie neu hochgeladen. Hand-gezeichnete SVG-Charts (kein D3) zeichnen
  sich beim Scrollen selbst.
- **Server-projizierte Karten:** Web-Mercator-Projektion läuft auf dem Server;
  der Browser bekommt fertige SVG-Pfade statt GeoJSON und Projektionscode.
- **Privacy by design:** Adressvorschläge laufen über einen eigenen Route
  Handler — IP und halbe Eingaben erreichen keinen Dritten. Gespeichert wird
  keine Adresse; der optionale anonyme Beitrag wird serverseitig auf
  Plausibilität geprüft (3–60 €/m², auch in der RPC) und erst nach Sichtung
  sichtbar.
- **Getestete Kernlogik:** Die Bewertungsregeln sind reine Funktionen ohne I/O
  und mit **45 Unit-Tests** abgedeckt — die Tests fanden u. a. einen
  Gleitkomma-Fehler an der ±5-%-Grenze. CI prüft Lint, Typen und Tests bei
  jedem Push.
- **Barrierearm:** Tastaturbedienbare Karten und Comboboxen (ARIA-Pattern),
  Skip-Link, `prefers-reduced-motion`, Hell/Dunkel ohne Flash.

## Architektur

```mermaid
flowchart LR
  subgraph Q[Offizielle Quellen]
    IBB[IBB Wohnungsmarktbericht<br/>XLSX]
    MS[Mietspiegel 2024<br/>PDF → JSON]
    GEO[Geoportal Berlin<br/>WFS · GeoJSON]
    EU[Eurostat NUTS]
  end
  subgraph GA[GitHub Actions]
    ING[TypeScript-Ingestion<br/>monatlich · idempotent]
    DRIFT[Drift-Check<br/>täglich]
  end
  subgraph DB[Supabase · Postgres + PostGIS]
    T[(Bezirke · Ortsteile<br/>Mietreihen · Wohnlagen<br/>Mietspiegel)]
    RPC[RPCs<br/>ST_Covers · KNN · ST_Simplify]
  end
  subgraph V[Next.js 16 auf Vercel]
    SSG[Seiten · SSG + ISR]
    SA[Server Action<br/>Fairness-Check + Zod]
    PX[Route Handler<br/>Adress-Proxy]
    OG[next/og<br/>Social Cards]
  end
  Q --> ING --> T
  DRIFT -. neue Ausgabe .-> Q
  T --> RPC --> SSG
  RPC --> SA
  RPC --> OG
  PX --> PH[(Photon Geocoder)]
```

## Tech-Stack

**Frontend** Next.js 16 (App Router, Server Components, Server Actions) ·
React 19 + React Compiler · TypeScript · Tailwind CSS v4 · Motion ·
MapLibre GL / react-map-gl · Recharts
**Daten** Supabase (Postgres, PostGIS, Row Level Security, RPCs) · Zod
**Infrastruktur** Vercel (ISR, OG-Images) · GitHub Actions (CI, Ingestion,
Drift-Check, Keep-Alive) · OpenFreeMap-Tiles · Photon/Nominatim
**Qualität** Vitest · ESLint (inkl. React-Compiler-Regeln) · strikte Typen

## Datenquellen

| Quelle | Inhalt | Lizenz |
|---|---|---|
| IBB Wohnungsmarktbericht 2025 | Angebotsmieten-Median je Bezirk, 2012–2025 | CC BY 4.0 |
| Berliner Mietspiegel 2024 | 163 Tabellenfelder (Spanne, Mittelwert) | amtliches Werk, § 5 UrhG |
| Wohnlagen zum Mietspiegel 2024 | 401.095 Adressen mit Wohnlage | dl-de-zero-2.0 |
| Geoportal Berlin | 12 Bezirke, 96 Ortsteile | Nutzungsbedingungen Geoportal Berlin |
| Eurostat GISCO NUTS 2024 | Bundesländer-Geometrien | frei mit Quellenangabe, © EuroGeographics |

Alle Quellen mit Stand und Link: [`/quellen`](https://mietcheck-map.vercel.app/quellen).

## Lokal starten

```bash
git clone https://github.com/Hendrik-srs/mietcheck-map.git
cd mietcheck-map
npm install
cp .env.example .env.local   # Supabase-URL und Keys eintragen
npm run dev                  # http://localhost:3000
```

Das Schema liegt in `supabase/migrations/` (chronologisch im SQL-Editor
anwenden), danach füllt `npm run ingest:all` die Datenbank.

| Befehl | |
|---|---|
| `npm run dev` | Dev-Server (Turbopack) |
| `npm run build` | Production-Build |
| `npm test` | Unit-Tests (Vitest) |
| `npm run lint` · `npm run typecheck` | Statische Prüfungen |
| `npm run ingest:all` | Alle Quellen neu einlesen (idempotent) |

## Projektstruktur

```
src/
├── app/                 Routen: /, /karte, /check, /bezirke, /bezirk/[slug], /quellen
│   ├── check/           Formular, Server Action (Zod), Adress-Combobox
│   └── api/             Adress-Proxy (Photon)
├── components/
│   ├── landing/         Zeitreise-Hero, Erklärgrafik, Pipeline
│   ├── map/             MapLibre-Karte, Layer-Styles, Panels
│   ├── charts/          SVG-Charts: Linien, Ranking, Sparklines
│   └── motion/          Scroll-Reveals, Count-up
└── lib/
    ├── assess.ts        Reine Bewertungslogik (getestet)
    ├── timeline.ts      Zeitreihen, Interpolation, Ranking (getestet)
    ├── geo-projection.ts Mercator + SVG-Pfade (getestet)
    └── data/            Datenbank-Zugriffe
scripts/ingest/          Ingestion-Pipelines
supabase/migrations/     Schema, RLS, RPCs
```

## Roadmap

- München, Hamburg und Köln mit eigenen Mietspiegeln
- Anonyme Community-Mieten in Karte und Ergebnis, sobald genug Volumen da ist
- Sondermerkmale (Ausstattung, Energie) als Spanneneinordnung im Check

Details: [`docs/ROADMAP.md`](docs/ROADMAP.md) · Entscheidungen und Aufbau:
[`docs/BUILD_EXPLANATION.md`](docs/BUILD_EXPLANATION.md)

## Hinweis

MietCheck Map ersetzt keine Rechtsberatung. Ob eine Miete zulässig ist, hängt
zusätzlich von Ausstattung, Modernisierungen und Ausnahmen der
Mietpreisbremse ab.

## Lizenz

[MIT](LICENSE) — Datenquellen unter ihren jeweiligen Lizenzen (siehe oben).
