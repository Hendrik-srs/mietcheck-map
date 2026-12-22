# MietCheck Map — Build Explanation (fertige Features)

> Was wurde gebaut, wie ist es technisch umgesetzt, warum diese Lösung.
> Offene Phasen → siehe [ROADMAP.md](ROADMAP.md).
> Aktueller Top-Stand → siehe [`../CLAUDE.md`](../CLAUDE.md).

---

## Tech-Stack-Entscheidungen (übergreifend)

| Wahl | Warum |
|---|---|
| **Next.js 16 (App Router) + TypeScript** | Meistgefragter DE-Stack 2026, gut fürs Portfolio/CV. Server Components reduzieren Client-Bundle. |
| **Tailwind CSS v4** | Eigene Komponenten im eigenen Design-System. Anfangs mit shadcn/ui, beim Redesign im Dezember 2026 entfernt. |
| **Supabase (Postgres + PostGIS)** | Auth + DB + Storage in einem, RLS für Security, Frankfurt-Region für DSGVO. PostGIS für Geo-Queries (Heatmaps, Proximity). |
| **MapLibre GL JS** (via react-map-gl@8) | Open Source, keine Mapbox-Token-Kosten. |
| **OpenFreeMap** (Tiles) | Kostenlos, kein API-Key, kein Account, keine Limits — der einzige Tile-Provider mit dieser Kombi. Verworfen: MapTiler (verlangt Account+Key). |
| **Eigenes SVG für Diagramme** | Anfangs Recharts. Beim Redesign ersetzt: weniger JavaScript, volle Kontrolle über Animation und Barrierefreiheit. |
| **Photon** (Adresssuche) | OpenStreetMap-Geocoder, für Vorschläge beim Tippen gebaut, ohne Schlüssel. Löste Nominatim ab, das diese Nutzung ausschließt. |
| **Vercel** | Free-Tier-Hosting, Auto-Deploy bei jedem Push, Preview-URLs. Backup-Plan: Cloudflare Pages (kein "non-commercial"-Constraint). |
| **GitHub Actions** | Monatlicher Import, tägliche Prüfung auf neue Ausgaben, Keep-Alive, Tests nach jedem Deployment. |
| **exceljs** (statt SheetJS/xlsx) | xlsx hat ungefixte high-severity Vulns (ReDoS, Prototype Pollution). exceljs hat nur eine moderate via uuid — akzeptabel für Script-only Dependency. |
| **Push direkt nach `main`** (kein PR) | Solo-Builder, direkter Deploy-Flow gewünscht. PR-Step käme erst mit externen Mitwirkenden. |
| **Migrations manuell im Supabase SQL Editor** | Supabase CLI absichtlich noch nicht eingerichtet. Workflow: Migration schreiben → User kopiert in Editor → "Success. No rows returned" → weitermachen. |

---

## Phase 1 — Setup & Foundation ✅

**Was**
- Next.js 16 + TS + Tailwind v4 + shadcn/ui Bootstrapping
- Supabase-Projekt (Frankfurt, neue API-Keys), PostGIS aktiviert
- Initial-Schema: `cities`, `districts`, `data_sources`, `rent_data_points` mit RLS
- Drei Supabase-Clients: `browser`, `server`, `admin`
- Polierte Landing-Page mit Pitch, Features, Datenquellen, Roadmap
- GitHub-Repo + Vercel-Auto-Deploy + Live unter mietcheck-map.vercel.app
- gh CLI + PATH gefixt, brew shellenv in zshrc

**Wie**
- Schema in [`supabase/migrations/20260502_0001_initial_schema.sql`](../supabase/migrations/20260502_0001_initial_schema.sql).
  Long-Format für `rent_data_points`: pro (source × district × period × metric) eine
  Zeile mit median/p25/p75/min/max/sample_size/property_type/age_range/size_range.
  Erlaubt heterogene Quellen ohne Schema-Drift.
- Drei Client-Patterns: `browser` (RLS via publishable key), `server` (SSR mit Cookies),
  `admin` (Server-only mit secret key, BYPASSED RLS — nur Ingestion).
- RLS aktiviert auf allen Tabellen, public-read-Policy, Writes nur via admin.

**Warum**
- Long-Format-Schema lebt mit verschiedenen Quellen mit (Mietspiegel, IBB, Destatis,
  Marktberichte). Ein Wide-Schema müsste pro neuer Quelle erweitert werden.
- Drei Clients statt einem: erzwingt explizite Wahl pro Code-Pfad, verhindert
  versehentliche Secret-Key-Lecks ins Frontend.

---

## Phase 2.1 — Berliner Bezirks-Geometrien ✅

**Was**
- 12 Berliner Bezirke als `MULTIPOLYGON` in `districts`-Tabelle
- Idempotentes Ingestion-Script (`npm run ingest:berlin-districts`)

**Wie**
- Quelle: Geoportal Berlin via TSB (CC-BY-equivalent, Attribution-Pflicht)
- Script: [`scripts/ingest/berlin-districts.ts`](../scripts/ingest/berlin-districts.ts)
  fetched GeoJSON, ruft pro Feature die RPC `upsert_district(...)` auf
- RPC promoviert Polygon → MultiPolygon mit `ST_Multi`, damit das Spalten-Type
  einheitlich bleibt
- Index auf `geometry` (GIST) + `city_id` für schnelle Lookups

**Warum**
- Geoportal Berlin: rechtssichere offizielle Quelle, klare Lizenz.
- `MULTIPOLYGON` als Spalten-Type: einige Bezirke (z. B. Spandau mit Inseln im
  Wannsee-Bereich) sind multipolygonal. Einheitlicher Type vereinfacht Queries.

---

## Phase 2.2 — IBB Wohnungsmarktbericht 2025 ✅

**Was**
- 168 `rent_data_points` (12 Bezirke × 14 Jahre 2012–2025)
- Metric: `angebotsmiete_median_eur_per_sqm`
- Range 2025: 11,56 €/m² (Marzahn-Hellersdorf) – 20,00 €/m² (Mitte)

**Wie**
- Quelle: IBB Wohnungsmarktbericht 2025 (CC-BY-4.0), XLSX direkt downloadbar
- Script: [`scripts/ingest/berlin-ibb.ts`](../scripts/ingest/berlin-ibb.ts) parsed mit
  `exceljs` alle Jahre 2012–2025
- Idempotenz via RPC `upsert_rent_data_point(...)` mit Key
  `(source, district, period, metric, property_type)` — re-runs überschreiben in place
- `data_sources.id = 'ibb_wohnungsmarktbericht_2025'` mit Quellen-URL und Lizenz

**Warum (Quelle gewechselt!)**
- Ursprünglich war der Berliner Mietspiegel 2024 als Quelle vorgesehen. **Verworfen**,
  weil die Tabelle Wohnlage × Baualter × Größe statt pro-Bezirk strukturiert ist —
  schwer zu aggregieren ohne eigene Annahmen.
- IBB liefert direkt einen Median pro Bezirk pro Jahr. Außerdem: kostenlose XLSX,
  klare Lizenz, jährliches Update.
- Mietspiegel bleibt aber relevant für Phase 4 (Mietpreisbremse braucht offizielle
  Vergleichsmiete) → Phase 2.2b.

---

> Die folgenden Abschnitte beschreiben den Stand von damals. Das Redesign vom
> Dezember 2026 hat Karte, Diagramme und Check ersetzt (weiter unten).

## Phase 3.1–3.4 — Interaktive Karte `/karte` ✅

**Was**
- Route `/karte` mit MapLibre-Karte, Heatmap-Choropleth, Klick-Sheet mit Detail-Panel,
  Legende mit Live-Range
- Mobile-responsive (Sheet macht das automatisch)

**Wie**
- Server Component lädt GeoJSON via RPC `get_districts_geojson('berlin')` —
  alles in einem Round-Trip (Geometrien + aktueller Median + Quellen-Metadaten +
  vollständiges `rent_history`-Array pro Feature)
- Client-Wrapper [`berlin-map.tsx`](../src/components/map/berlin-map.tsx) mit
  `next/dynamic` + `ssr: false` lädt [`berlin-map-inner.tsx`](../src/components/map/berlin-map-inner.tsx)
  (MapLibre + Sheet + Legend)
- Style: OpenFreeMap Positron (gratis, kein Key)
- Heatmap: Yellow→Red Choropleth, Range dynamisch aus min/max der aktuellen Daten
- Legende bottom-right, Detail-Sheet shadcn `<Sheet>` (controlled via `open`/`onOpenChange`)

**Warum**
- Single-Round-Trip-RPC statt mehrere Queries: weniger Latenz, einfacher zu cachen
  später (`'use cache'` ist vorbereitet aber noch nicht aktiviert).
- `next/dynamic` mit `ssr: false`: MapLibre kann nur im Browser rendern (`window`-
  Abhängigkeit). Pattern: Client-Wrapper → dynamic → Inner-Component, weil
  `next/dynamic` mit `ssr: false` nur aus Client Components erlaubt ist.
- shadcn = base-ui-Variante (nicht Radix): `<Sheet>` wird controlled über
  `open` / `onOpenChange`.

**Gotcha (für zukünftige Sessions)**
- MapLibre flacht `feature.properties` ab: alle verschachtelten Objekte werden zu
  JSON-Strings. `rent_history` muss client-seitig mit `JSON.parse()` rekonstruiert
  werden — siehe `parseDistrictProperties()` in `berlin-map-inner.tsx`.

---

## Phase 5.1 — Historische Daten 2012–2025 ✅

**Was**
- 168 historische `rent_data_points` für jeden Bezirk pro Jahr 2012–2025

**Wie**
- Im selben Ingestion-Script wie Phase 2.2 (`berlin-ibb.ts`) — IBB-XLSX enthält
  bereits alle Jahre als separate Tabs/Spalten
- Migration [`0006_districts_geojson_with_history.sql`](../supabase/migrations/20260504_0006_districts_geojson_with_history.sql)
  erweitert die GeoJSON-RPC um ein `rent_history`-Array pro Feature

**Warum**
- IBB liefert die Historie kostenlos mit — kein Grund auf Destatis zu warten.
- `rent_history` direkt im GeoJSON-Feature: vermeidet Second-Roundtrip beim
  Sheet-Open für die Trend-Linie.

---

## Phase 5.2 — Trend-Chart im Detail-Sheet ✅

**Was**
- Recharts LineChart 2012–2025 im Detail-Sheet pro Bezirk
- %-Indikator relativ zu 2012 ("+47% seit 2012")

**Wie**
- Komponente [`rent-history-chart.tsx`](../src/components/map/rent-history-chart.tsx)
- Daten kommen aus `feature.properties.rent_history` (siehe Gotcha oben:
  JSON.parse client-seitig)
- Recharts: ResponsiveContainer + LineChart + XAxis (Jahr) + YAxis (€/m²) + Tooltip

**Warum**
- Recharts statt eigene SVG-Implementierung: Tooltip + Responsive sind out-of-the-box.
- %-Indikator macht die Zahl kontextualisiert greifbar (raw Linie ist nur Linie).

---

## Phase 4.1–4.4 — Fairness-Check `/check` (MVP) ✅

**Was**
- Route `/check` mit Form (Adresse, Wohnfläche, Kaltmiete)
- Adresse → Nominatim-Geocoding (OSM, free, kein Key)
- Lat/Lon → PostGIS `ST_Covers` findet enthaltenden Bezirk
- Vergleich mit IBB-Median des Bezirks → Verdict (4 Stufen) + €/Monat-Differenz
- Quellen-Link, starker Disclaimer (keine Rechtsberatung)

**Wie**
- [`src/app/check/page.tsx`](../src/app/check/page.tsx) — Server Component, rendert `<CheckForm>`
- [`src/app/check/check-form.tsx`](../src/app/check/check-form.tsx) — Client Component
  mit `useActionState`, Form-Felder shadcn `Input`/`Label`, Verdict-Panel mit 4
  farbcodierten Zuständen (`guenstig` / `marktueblich` / `ueber_markt` /
  `weit_ueber_markt`)
- [`src/app/check/actions.ts`](../src/app/check/actions.ts) — `"use server"`,
  Zod-Validation, ruft Geocoding + DB-Lookup auf
- [`src/lib/geocoding.ts`](../src/lib/geocoding.ts) — Nominatim-Wrapper, scoped auf Berlin,
  User-Agent gesetzt (Nominatim-Usage-Policy)
- [`src/lib/data/fairness.ts`](../src/lib/data/fairness.ts) — `findDistrictByPoint()` +
  `assessFairness()` mit Verdict-Tiers basierend auf %-Abweichung
- Migration [`0007_find_district_by_point.sql`](../supabase/migrations/20260505_0007_find_district_by_point.sql)
  — RPC `find_district_by_point(city_id, lon, lat)` mit `ST_Covers` (geography)

**Warum**
- Nominatim statt Photon/Mapbox: free, kein Key, Open-Source-Policy. Limits
  (~1 req/sec) reichen für user-getriebenes Form locker.
- `ST_Covers` statt `ST_Contains`: behandelt Punkte exakt auf der Polygon-Grenze
  korrekt (`Contains` würde sie ausschließen).
- 4-stufiger Verdict: einfaches mentales Modell für Nicht-Juristen.
  Schwellen: <-5% / ±5% / +5–15% / >+15%.
- `useActionState` (React 19) statt eigenes State-Handling: progressive enhancement
  (funktioniert auch ohne JS), Server-Action returns Form-State direkt.
- Server-Action statt API-Route: weniger Boilerplate, Type-Safety End-to-End.

**Bewusst noch nicht drin (kommt in Phase 4.5 / 2.2b)**
- Anonymisierte Speicherung der eingegebenen Daten
- Mietspiegel-konforme Berechnung (aktuell nur Vergleich gegen Markt-Median)
- Mietpreisbremse-Rückforderungs-Schätzung
- PDF-Export, Share-fähiges OG-Image

---

## Redesign & Zeitreise (Dezember 2026) ✅

**Was:** Komplettes visuelles Redesign plus neue Funktionen, mit dem Ziel,
dass das Projekt nach außen (Portfolio, Recruiter) sofort überzeugt.

**Design-System** (`globals.css`): redaktioneller Look statt
shadcn-Standard — warmes „Papier“ (hell) und tiefe „Tinte“ (dunkel) als
Neutrale, *Instrument Serif* für Headlines, Geist Mono für Zahlen. Die einzige
gesättigte UI-Farbe ist `--ember`, abgeleitet aus dem oberen Ende der
Mietskala: Markenfarbe und Datenfarbe sind dasselbe. Das Logo ist ein
3×3-Choropleth in den Stops der Skala (`components/logo.tsx`, `app/icon.svg`).

**Farbskala** (`rent-color.ts`): Domain jetzt 6–21 €/m² statt 11–21, damit
die Zeitreise 2012 (5,17 €) bis 2025 (20,00 €) auf **einer** festen Skala
läuft. Ein Bezirk wird nur dunkler, weil seine Miete stieg — nie, weil die
Skala neu angepasst wurde.

**Zeitreihen** (`lib/timeline.ts` + `lib/data/timeline.ts`): eine Abfrage
holt alle 12 × 14 Mediane; reine Funktionen für Mittelwert, Veränderung,
CAGR, Interpolation (`valueAt`) und Ranking. Alle Seiten rechnen damit, also
nennen alle dieselben Zahlen. `lib/data/berlin.ts` bündelt Übersichts­geometrie,
Zeitreihe und Quelle mit `React.cache` — die Bezirksseiten brauchen den
1,2-MB-RPC nicht mehr.

**Landing:** Hero mit `BerlinTimelapse` (SVG, server-projiziert): spielt
2012→2025 einmal ab, sobald sie sichtbar wird; die Uhr läuft linear, die
Jahresanzeige mit Smoothstep pro Jahr (bleibt kurz auf jedem Jahr stehen).
Danach Story-Sektionen: Linien-Chart aller Bezirke mit Event-Markern
(Mietpreisbremse 2015, Mietendeckel 2020), Ranking-Balken, „Markt gegen
Recht“-Grafik mit einer echten Mietspiegel-Zeile, Werkzeug-Bento,
Pipeline-Architektur, Quellen, Roadmap.

**Karte:** Zeitregler mit Play. Werte gehen pro Frame in MapLibre
*feature state* (`promoteId: "id"`), die Paint-Expression liest
`coalesce(feature-state.rent, rent_median)` — GPU-Umfärbung ohne
GeoJSON-Upload. Ranking-Leiste mit `layout`-Animation (Bar-Chart-Race),
Hover-Tooltip, nicht-modales Detailpanel (Desktop rechts, Mobil
Bottom-Sheet mit Swipe). Labels tragen den Wert des gewählten Jahres. Beim
Laden fliegt die Karte von Deutschland nach Berlin.

**Check:** „Beispiel ausfüllen“ (holt Koordinaten über den eigenen Proxy),
Live-Vorschau €/m² beim Tippen, Fortschrittsanzeige der echten Prüfschritte,
animiertes Ergebnis. Bewertungslogik nach `lib/assess.ts` verschoben (rein,
testbar) — dabei fiel ein Gleitkomma-Fehler auf: 840 € auf 50 m² gegen
16 €/m² ergab +5,000000000000004 % und kippte ins falsche Band. Jetzt wird vor
dem Schwellenvergleich gerundet.

**Neu:** `/bezirke` (Vergleich aller 12), Bezirksseiten mit Mini-Karte,
KPI-Count-ups, berechneten Trend-Fakten und Datentabelle, OG-Bilder mit
echter Karte (`lib/og.tsx`), 404-Seite, Skip-Link.

**Qualität:** Vitest (45 Tests für Bewertung, Zeitreihen, Projektion,
Farbskala, Plausibilität) und `.github/workflows/ci.yml` (Lint, Typecheck,
Tests bei jedem Push).

**Gotchas aus dieser Session:**
- `react-hooks/set-state-in-effect` (React Compiler) verbietet setState im
  Effect-Body. Muster: Zustand ableiten (`isPlaying = playing && year < last`,
  `t = reduce && !touched ? last : …`) statt per Effect zurücksetzen.
- Motion animiert `width` nicht sauber von `0` (px) nach `%` — immer
  `initial={{ width: "0%" }}`.
- Next-16-Dev-Server und `next build` teilen sich `.next/`; nach einem Build
  kann der Dev-Server veraltetes CSS ausliefern → Dev-Server neu starten,
  notfalls `.next/dev` löschen.
- MapLibres `ExpressionSpecification` ist nicht exportiert; abgeleitet aus
  `Extract<LayerSpecification, { type: "fill" }>` (`map-layers.ts`).

---

## Mietspiegel 2026, Regensburg, Messbarkeit (Dezember 2026) ✅

**Anlass:** Drei Schritte für das Portfolio: Qualität messbar machen, README für
den ersten Eindruck, zweite Stadt. Beim Prüfen der Datenlage fiel auf, dass
Berlin seit dem 28.05.2026 einen neuen Mietspiegel hat und wir noch mit 2024
verglichen.

**Mietspiegel als Code statt Tabelle** (`src/lib/mietspiegel/`). Früher:
JSON → DB-Tabelle → RPC. Jetzt: JSON im Repo + reine Funktion. Kein Roundtrip,
keine Migration pro Ausgabe (die alte Tabelle trug das Jahr im Namen), und die
Rechenbeispiele aus den Broschüren sind Unit-Tests. Beide Städte liefern
dieselbe `RentReference` (Spanne, Vergleichsmiete, Rechenschritte, Hinweise).
Die Tabelle `berlin_mietspiegel_2024` und ihr RPC liegen ungenutzt in der DB.

- *Berlin:* 189 Zeilen; fünf Merkmalgruppen zu je ±20 % verschieben die
  Vergleichsmiete innerhalb der Spanne (Orientierungshilfe, Abschnitt 11).
- *Regensburg:* Basismiete nach Fläche, Prozentwerte werden **addiert** und
  einmal angewendet, Spanne ±16 %. In drei Stadtbezirken gilt für einen kleinen
  Teil ein anderer Lagewert, dessen Grenze nur als Bild existiert. Dort rechnen
  wir mit dem höheren Wert und sagen es.
- *Mietpreisbremse:* Neubau ab Baujahr 2015 wird nicht mehr als möglicher
  Verstoß markiert (§ 556f BGB, Erstnutzung nach dem 01.10.2014).

**Warum Regensburg und nicht Düsseldorf:** Düsseldorfs Mietspiegel stammt von
Mieterverein und Haus & Grund, eine offene Lizenz ist nicht erkennbar.
Regensburg hat einen amtlichen qualifizierten Mietspiegel, offene Grenzen
(CC BY 4.0) und wie ganz Deutschland Zensus-Mieten im 100-m-Gitter.

**Regensburgs Mieten** (`scripts/ingest/regensburg.ts`): Der Zensus kennt keine
Stadtbezirke. Jede Zelle zählt zum Bezirk, in dem ihr Mittelpunkt liegt, der
Bezirkswert ist das nach Wohnungen gewichtete Mittel. Die Projektionen (UTM 32,
LAEA) sind in `lib/projections.ts` ausgeschrieben statt per Bibliothek.
Gezahlte Mieten haben eine eigene Farbskala (6–13 €), weil sie mit Berliner
Angebotsmieten nicht vergleichbar sind; jede Legende nennt die Zahlen.

**Rasterkarte als SVG** (`lib/rent-grid.ts`): 2.065 `<rect>` wären 200 KB
Markup. Stattdessen je Farbe ein Pfad aus kleinen Quadraten. Die erste Fassung
nutzte Linien der Länge null mit quadratischen Enden — in Safari wurden daraus
kleine Sterne. Deshalb laufen die Browser-Tests jetzt auch in WebKit und Firefox.

**Performance (Lighthouse, Handy, vorher → nachher, lokal gemessen):**
Startseite 84 → 100, Karte 63 → 94.
- *LCP:* Text, der mit `opacity: 0` startet, zählt nicht als gezeichnet. Der
  Hero gleitet jetzt nur noch (`animate-rise`). LCP der Startseite 4,5 s → 1,2 s.
- *Kartendaten:* steckten im HTML von `/karte` und wurden von jeder Seite per
  Link-Prefetch mitgeladen (250 KB). Jetzt `/api/karte/[stadt]`, statisch,
  vereinfacht auf 10 m, 18 KB.
- *Erstes Bild:* `map-poster.tsx` zeichnet Deutschland auf dem Server exakt
  dort, wo MapLibre es zeigen wird, und blendet dann über.
- *Zeitreise:* `paint()` schreibt direkt ins DOM, React rendert einmal pro Jahr.
  Die Karte hält statt des Zooms nur noch „Bezirke sichtbar ja/nein“ im State.

**Drift-Check** (`scripts/drift-check.mjs`): Die alte Fassung probte geratene
PDF-Adressen, die nie existierten — auch nicht für die Ausgabe, die wir schon
nutzten. Regel seitdem: Eine Prüfung, die ihren bekannten Positivfall nicht
findet, ist kaputt und muss rot werden.

**Live-Tests** (`.github/workflows/live.yml`): starten auf `deployment_status`
von Vercel und laufen gegen die öffentliche Seite. Vorteil gegenüber einem
Build in der CI: echte Datenbank, echtes CDN, keine Zugangsdaten.

**Gotchas:**
- `count: "exact"` auf 400k Zeilen läuft in den Statement-Timeout, während der
  Ingest schreibt, und reißt den Seitenaufbau mit. Jetzt `planned` + abrunden.
- React 19 setzt unkontrollierte Felder nach einer Form-Action zurück; die
  Merkmal-Felder sind deshalb kontrolliert.
- Lighthouse-Einzelläufe streuen stark (54 und 84 auf derselben Seite). Immer
  den Median mehrerer Läufe nehmen.
- Tailwind v4: `--text-color-*` trennt Textfarbe von Füllfarbe. So ist
  `bg-ember` kräftig und `text-ember` trotzdem lesbar (≥ 4,5:1).

---

## Vorzeigbar machen (Dezember 2026) ✅

**Anlass:** Das Projekt soll bei Bewerbungen gezeigt werden, auf fremden Geräten und
in fremden Netzen.

- **Safari und Firefox** in den Browser-Tests. Funktional war alles grün; erst
  Screenshots zeigten die Sterne in der Regensburg-Karte. Merksatz: Grüne Tests
  sagen nichts über das Aussehen. Bei neuen Zeichentricks in WebKit nachsehen.
- **Ausfälle:** `use-basemap.ts` lädt den Kartenstil selbst (4 s Limit) und fällt
  auf eine leere Fläche zurück. `arrive()` übergibt spätestens 3,5 s nach dem Stil,
  statt auf MapLibres `load` zu warten, das jede Kachel braucht. Ohne WebGL kommt ein
  Hinweis mit Links. Das Beispiel im Check bringt seine Koordinaten mit.
- **`/projekt`:** erklärt den Aufbau auf der Website selbst. Die Beispielanfrage dort
  ist berechnet (`lib/data/trace.ts` + dieselben Funktionen wie im Check).
- **Zahlenfelder** sind Textfelder mit `parseGermanNumber`: `type="number"` liest
  „1.250“ als 1,25.
- **Tippen vor dem Laden:** Das HTML ist vor den Skripten da. Was man in dieser
  Lücke in kontrollierte Felder tippte, löschte React beim nächsten Rendern.
  `use-early-input.ts` übernimmt den Text beim Start; `e2e/langsam.spec.ts` hält
  die Skripte künstlich zurück. Gefunden haben es die langsameren Rechner auf
  GitHub. Neue kontrollierte Felder auf statischen Seiten brauchen den Hook.
- **PDF:** kein PDF-Generator, sondern ein Druck-Stylesheet und `window.print()`.
- **Sicherheits-Header** in `next.config.ts`. Neue externe Quellen im Browser müssen
  in die CSP, sonst sind sie still blockiert (die Seiten-Tests schlagen dann an).
- **Große `blur()`-Flächen** zeichnet Safari fleckig oder gar nicht → `.glow` ist ein
  Verlauf.

---

## Prüfrunde vor dem Vorzeigen (22. Dezember 2026) ✅

**Anlass:** Bewerbungsgespräch. Gesucht wurden Fehler, die grüne Tests nicht zeigen,
durch Bedienen der Live-Seite mit falschen, halben und ungewöhnlichen Eingaben.

- **Adresssuche** (`lib/address-match.ts`, `lib/address-search.ts`,
  `lib/data/address-catalogue.ts`): Vorher zählte Photons erster Treffer. „Sonnenalle 100“
  wurde zu Nr. 255, „Potsdamer Platz 1“ zu Marlene-Dietrich-Platz 1, „Hauptstraße 5“ gibt
  es viermal, und Karl-Marx-Straße 12 fand Photon gar nicht. Jetzt:
  1. Text zerlegen (Straße, Nummer, Buchstabe, Postleitzahl).
  2. Mit Postleitzahl: `berlin_wohnlagen` fragen. Der Index beginnt mit `plz`, deshalb
     geht es nur damit (76 ms statt Zeitüberschreitung).
  3. Sonst Photon. Ein Treffer zählt nur, wenn Straße (ein Tippfehler je acht Buchstaben)
     und Hausnummer stimmen. Mehrere Postleitzahlen → nachfragen statt raten.
  4. Kennt Photon nur die Straße, liefert sie die Postleitzahl für Schritt 2.
- **Ausfall von Photon:** Beim Messen sperrte der Dienst die Leitung nach wenigen Dutzend
  Anfragen. Adressen mit Postleitzahl funktionieren jetzt trotzdem, sonst sagt die Meldung,
  dass sie hilft. Merke: nie in Serie gegen Photon testen.
- **Adresszahl:** Der Planner schätzte 402.893, es sind 400.505. „Über 402.000“ war also
  falsch. Jetzt auf Zehntausend abgerundet.
- **Formular:** Vorschläge schließen beim Verlassen des Felds, auch wenn die Antwort erst
  danach kommt. Nach einem Fehler springt der Fokus ins erste falsche Feld.
- **Prüfungen, die nichts merkten:** Der Keep-Alive rief nur eine statische Seite auf und
  wäre auch ohne Datenbank grün geblieben, er fragt sie jetzt direkt. Ein offenes Issue
  „Prüfung defekt“ verhinderte Meldungen über neue Ausgaben, es schließt sich jetzt selbst.
- **Karte ohne WebGL:** Lighthouse meldete auf GitHub 95 statt 100 für `/karte`, lokal immer
  100. Neueres Chrome bietet ohne Grafikkarte kein WebGL mehr, dort wurde also der
  Ersatzhinweis bewertet, hinter dem die Überschrift mit 40 % Deckkraft durchschien. Behoben;
  Lighthouse zeichnet die Karte jetzt per Software und nennt bei Rot die verletzte Regel.
- **Kartenbeschriftung:** Bei der Startansicht fehlten zwei Berliner und zwei Regensburger
  Namen, weil sie sich berührten. `text-variable-anchor-offset` lässt sie ausweichen.
- **Import bricht nicht mehr ab:** Beim Probelauf schloss der WFS auf Seite 149 von 201 einmal
  die Verbindung, und der ganze Lauf war verloren. `scripts/ingest/retry.ts` wiederholt den
  einzelnen Schritt, der Workflow notfalls das ganze Skript.
- **Korrektur an der Quelle:** Derselbe Lauf änderte einen Wert, Reinickendorf 2021 von 9,66 auf
  8,99 €. Die IBB hatte ihre Datei am 18.12.2026 berichtigt; vorher stand dort der Wert von 2022.
- **„Eingelesen“ auf `/quellen`** zeigte den ersten Import. Die Skripte schreiben das Datum
  jetzt bei jedem Lauf.

---

## Keep-Alive-Infrastruktur ✅

**Was**
- Täglicher Cron-Ping gegen Supabase (verhindert Free-Tier-Auto-Pause nach 7 Tagen)
- Monatlicher Heartbeat-Commit (verhindert GitHub-Workflow-Auto-Disable nach 60 Tagen)

**Wie**
- [`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml) läuft täglich
- Ping: Abfrage der Tabelle `cities` über Supabase REST, danach ein Aufruf der Website
- Heartbeat: alle 30 Tage editiert der Workflow [`.github/heartbeat.txt`](../.github/heartbeat.txt)
  und committet → GitHub sieht Repo-Aktivität → Workflow bleibt aktiv

**Warum**
- Supabase Free pausiert nach 7 Tagen Inaktivität → Erstaufruf bricht ab
- GitHub deaktiviert Workflows nach 60 Tagen ohne Commit → Cron stirbt
- Beide Probleme verkettet: ohne Cron pausiert Supabase, ohne Commit stirbt der Cron
- User wollte explizit "ich möchte nicht daran denken müssen" → komplett
  selbstheilende Lösung

---

## Datenbank-Schema (Phase 1)

| Tabelle | Zweck |
|---|---|
| `cities` | Städte (ID = slug, mit centroid+bbox). Berlin first. |
| `districts` | Bezirke / Ortsteile / PLZ als `MULTIPOLYGON`. Hierarchisch via `parent_id`. |
| `data_sources` | Provenance-Registry: jede Datenquelle mit URL, Lizenz, Typ. |
| `rent_data_points` | Long-Format: pro (source × district × period × metric) eine Zeile. |

Alle Tabellen: RLS aktiviert, public-read-Policy. Writes nur via admin-Client.

## RPC-Funktionen in Supabase

| RPC | Zweck |
|---|---|
| `upsert_city(...)` | Idempotenter City-Insert mit GeoJSON bbox |
| `upsert_district(...)` | Idempotenter District-Insert (Polygon→MultiPolygon Promotion) |
| `upsert_rent_data_point(...)` | Idempotente rent observation, keyed auf (source, district, period, metric, property_type) |
| `get_districts_geojson(city_id)` | FeatureCollection mit aktuellem Median + komplettem `rent_history` Array |
| `find_district_by_point(city_id, lon, lat)` | Bezirk der den Punkt enthält + aktuelle Angebotsmiete + Quellen-Metadaten. `ST_Covers` (geography). Empty result wenn Punkt außerhalb. |

---

## Was läuft wo

- **Live:** https://mietcheck-map.vercel.app
- **Repo:** https://github.com/Hendrik-srs/mietcheck-map
- **Supabase Region:** Frankfurt (DSGVO)
- **Tile-Provider:** OpenFreeMap (Positron-Style)
- **Adresssuche:** Berlins amtliche Adressliste (eigene Datenbank), sonst Photon (OSM)
