Workflow-Guide → .claude/WORKFLOW.md

@AGENTS.md

# MietCheck Map — Projekt-Kontext für Claude

## Worum es geht

Open-Source-Mietpreis-Karte mit Fairness-Check für Berlin und Regensburg. USP: **ausschließlich
offizielle, frei zugängliche Quellen** (Mietspiegel, IBB, Destatis, BBSR, BORIS-D,
Open Data der Länder). Kein Scraping. Jeder Datenpunkt mit Quelle verlinkt.
Ziel: portfolio-tauglich, später potenziell monetarisierbar.

Live: https://mietcheck-map.vercel.app · Repo: https://github.com/Hendrik-srs/mietcheck-map

## Aktueller Stand

**Live (✅):** Phase 1 (Setup) · 2.1 (12 Bezirks-Geometrien)
· 2.1b (96 Ortsteil-Geometrien, feinerer Adress-Lookup)
· 2.2 (IBB-Mietdaten 2012–25) · 2.2b (Berliner Mietspiegel + 400k Wohnlagen-Adressen)
· 2.4 (Auto-Ingestion via GitHub Actions, monatlich + täglicher Drift-Check)
· 3.1–3.4 (`/karte` mit Heatmap + Detail-Sheet) · 5.1 (Historie) · 5.2 (Trend-Chart)
· 5.3 (SEO-Seiten `/bezirk/[slug]` für alle 12 Bezirke + OG-Image + JSON-LD)
· 5.4 (Öffentliche Quellen-Übersicht `/quellen`)
· 4.1–4.4 MVP + 4.5 (`/check` mit IBB-Markt-Vergleich + Mietspiegel-Vergleich +
anonymem Opt-in-Beitrag) · Keep-Alive (Cron + Heartbeat)
· **Redesign Dez. 2026**: eigenes Design-System (Papier/Tinte + Ember,
Instrument Serif), Zeitreise-Hero 2012–2025, Karte mit Zeitregler/Ranking/
Bottom-Sheet, Check mit Demo-Button + Live-Vorschau, `/bezirke`,
OG-Bilder mit Karte, Vitest + CI-Workflow
· **Mietspiegel 2026 + Regensburg Dez. 2026**: beide Mietspiegel als Code
(`src/lib/mietspiegel/`), `/regensburg` mit 100-m-Zensusraster, Ausstattung im
Check, Karte mit zwei Städten, Playwright + axe + Lighthouse nach jedem
Deployment (`live.yml`), README englisch + deutsch mit Demo-GIF
· **Vorzeigbar Dez. 2026**: `/projekt`, Ergebnis als PDF, Tests auch in Safari +
Firefox, Ausfallsicherheit der Karte, Fehlerseiten, Sicherheits-Header
· **Prüfrunde 22.12.2026** (vor dem Bewerbungsgespräch am 08.01.2027): Adresssuche
ohne Raten und ohne Abhängigkeit von Photon, Fokus auf Formularfehler, 320 px,
alle Bezirke beschriftet, ehrliche Prüf-Workflows

**Was als nächstes ansteht** (in Prioritätsreihenfolge):
1. **Phase 6** — nächste Stadt, Hamburg zuerst (Datenlage in der ROADMAP)
2. **Phase 4.5+** — Crowdsourced-Mieten in Karte/Verdict einbinden, sobald Volumen da
3. **Phase 7** — Monetarisierung (Premium-PDF-Report, Affiliate, API-Access)

**Operative Notizen**
- **Crowdsourced-Submissions** liegen als `status='pending'` in `crowdsourced_rents`.
  Review im Supabase-Studio: Status auf `approved` setzen → Eintrag wird public.
- **GitHub-Repo-Secrets** für `auto-ingest.yml` einmalig setzen:
  `NEXT_PUBLIC_SUPABASE_URL` und `SUPABASE_SECRET_KEY` (Settings → Secrets and
  variables → Actions). Workflow läuft sonst automatisch monatlich.

- **Neue Mietspiegel-Ausgabe**: der tägliche Drift-Check öffnet ein Issue.
  Berlin: PDF laden → `npx tsx scripts/extract/berlin-mietspiegel.ts <pdf>`,
  WFS-Jahr in `berlin-wohnlagen.ts` hochsetzen, `npm run ingest:berlin-wohnlagen`.
  Regensburg analog mit `extract/regensburg-mietspiegel.ts` + Prozentwerte in
  `mietspiegel/regensburg.ts`. Danach `current` in `drift-check.mjs` erhöhen.
- **Demo-Clip + Screenshots** nach Design-Änderungen neu erzeugen:
  `node scripts/record-demo.mjs` (gegen `npm run start -- -p 3100`).

**Bekannte Caveats / TODOs**
- **Preview-Pane drosselt rAF auf ~2 fps**: Animationen (Zeitreise, Reveals)
  wirken dort zäh — kein Code-Problem. Für echte Abläufe headless Chrome per
  CDP (siehe BUILD_EXPLANATION, „Redesign“) oder die Live-URL nutzen.
- **Dev-Server nach `next build`**: beide teilen `.next/`; danach kann der
  Dev-Server altes CSS ausliefern → neu starten, notfalls `.next/dev` löschen.
- **MapLibre-Tiles laden in der Preview-Umgebung unzuverlässig**: mal
  rendern Basemap und Glyphen, mal bleibt die Fläche leer — unabhängig vom
  Code. Eigene GeoJSON-Layer (Bezirke, Bundesländer) zeichnen trotzdem.
  Heißt: `rent-map-inner.tsx` nach Deploy auf der Live-URL gegenchecken,
  besonders Basemap-Wechsel (positron/dark) und Label-Layer.
- **MapLibre beschriftet pro Polygon-*Teil***: Ein Symbol-Layer auf einer
  Polygon-Quelle rendert den Namen für jeden Teil eines MultiPolygons —
  Schleswig-Holstein achtmal (Inseln), Pankow zweimal (Vermessungs-Splitter).
  Beschriftungen laufen deshalb über eigene **Punkt-Quellen** mit je einem
  Anker pro Gebiet (`label_lon/lat` aus PostGIS bzw. `labelLon/labelLat` im
  Bundesland-JSON). Bei neuen Layern gleich so anlegen.
- **React 19 hoisted `<title>`**: In SVGs darf kein `<title>`-Kind stehen —
  React behandelt es als Document-Metadata und verschiebt es in den `<head>`,
  was die Hydration bricht (React-Error #418). Für SVG-Tooltips/a11y
  stattdessen `aria-label` nutzen. Kostete in dieser Session eine
  Debug-Runde.
- **Ungenutzt in der DB**: `berlin_mietspiegel_2024`, ihr Upsert-RPC und
  `find_mietspiegel_2024_row`. Die Mietspiegel liegen als Code im Repo. Alte
  Quellen blendet `SUPERSEDED` in `lib/data/sources.ts` aus.
- **Upsert löscht nicht**: Nach dem Wechsel auf eine neue Ausgabe bleiben in
  `berlin_wohnlagen` Adressen liegen, die der neue Katalog nicht mehr kennt.
  Erkennbar an `updated_at` vor dem Import. Vor dem Löschen jeden Schlüssel
  gegen den WFS der neuen Ausgabe prüfen (höchstens 20 pro Anfrage) und
  Hendriks OK holen. Für 2026 erledigt am 07.12.2026 (2.668 Adressen).
- **Regensburg, drei Teilgebiete**: Keilberg, Irl und Stadtamhof nördlich des
  Kanals haben eigene Lagewerte ohne offene Grenzen → wir rechnen mit dem
  höheren Wert und zeigen einen Hinweis.
- **Keep-alive Runner-Allocation**: am 06.05.2026 einmal cancelled (GitHub-Runner-
  Pool-Glitch, kein Code-Bug). Gehärtet mit zweitem Slot um 18:17 UTC. Wenn
  beides an einem Tag failt → Supabase erst nach 7 Tagen ohne Ping pausiert.
- **`/karte` nutzt nicht SiteHeader**: absichtlich, weil die Map ein eigenes
  Overlay-Pattern (pointer-events) hat. Bei künftigen Header-Änderungen
  Map-Header separat anfassen.
- **Wohnlagen-Ingest dauert ~10 Min** wegen 401 095 Adressen × 2 000 pro Batch
  über den WFS. Idempotent — Re-Run überschreibt in place. Auto-Ingest läuft
  monatlich um 02:30 UTC, kein User-Impact.

→ **Details aller offenen Phasen:** [docs/ROADMAP.md](docs/ROADMAP.md)
→ **Was/Wie/Warum bei fertigen Phasen:** [docs/BUILD_EXPLANATION.md](docs/BUILD_EXPLANATION.md)

## Architektur-Überblick

**Stack:** Next.js 16 (App Router) + TS · Tailwind v4 (eigene Komponenten,
kein UI-Kit) · Motion · Supabase Postgres+PostGIS (Frankfurt) · MapLibre GL JS
· Vercel · OpenFreeMap-Tiles · Photon-Geocoder · Vitest + Playwright · GitHub Actions.
Charts sind handgeschriebenes SVG, bitte keine Chart-Bibliothek zurückholen.

```
src/
├── app/
│   ├── page.tsx                  # Landing (Zeitreise-Hero + Story-Sektionen)
│   ├── karte/page.tsx            # Karte: server-gezeichnetes erstes Bild + RentMap
│   ├── regensburg/               # Stadtseite (Raster, drei Niveaus, Mietspiegel-Labor)
│   ├── bezirke/ · bezirk/[slug]/ # Berlin: Vergleich und SEO-Seiten
│   ├── check/
│   │   ├── actions.ts            # "use server": compareBerlin / compareRegensburg
│   │   ├── check-form.tsx        # Städtewahl, Demo, Live-Vorschau
│   │   ├── feature-fields.tsx    # Ausstattung je Stadt
│   │   └── result-panel.tsx      # Urteil, Maßstäbe, Rechnung
│   ├── projekt/                  # So ist es gebaut (berechnete Beispielanfrage, Messwerte)
│   ├── quellen/ · error.tsx · global-error.tsx · not-found.tsx · opengraph-image.tsx
│   └── api/
│       ├── karte/[stadt]/        # statisches JSON: Grenzen + Werte der Karte
│       └── adress-vorschlaege/   # Photon-Proxy
├── components/
│   ├── landing/ · charts/ · motion/ · ui/ (nur input, label, select)
│   ├── regensburg/               # rent-grid (Server), grid-inspector, rent-levels, mietspiegel-lab
│   └── map/                      # rent-map(-inner), use-basemap, map-poster, map-layers, map-panels
└── lib/
    ├── cities.ts                 # Städteverzeichnis: Grenzen, Wording, Demo, Links
    ├── mietspiegel/              # berlin.ts, regensburg.ts + JSON, types.ts (RentReference)
    ├── assess.ts                 # Urteile Markt + Mietspiegel (getestet)
    ├── address-search.ts         # Photon: Vorschläge; locateAddress für getippte Adressen
    ├── address-match.ts          # Adresse zerlegen, Treffer prüfen (getestet)
    ├── rent-color.ts             # Farbskalen: Angebot 6–21 €, gezahlt 6–13 €
    ├── rent-grid.ts · projections.ts · geo-projection.ts · svg-shapes.ts · timeline.ts
    ├── data/                     # DB-Zugriffe; city-map.ts (Karte), address-catalogue.ts, regensburg.ts/.json
    └── supabase/{server,static,admin}.ts

scripts/ingest/                   # berlin-{districts,ortsteile,ibb,wohnlagen}, regensburg
scripts/extract/                  # Mietspiegel-PDF → JSON, mit Plausibilitätsprüfung
scripts/{drift-check,lighthouse,record-demo,screenshot}.mjs
e2e/                              # Playwright: check, karte, seiten (inkl. axe)
supabase/migrations/              # 0001..0016 (manuell im SQL Editor anwenden)
.github/workflows/                # ci, live (nach Deployment), auto-ingest, keep-alive
```

**Tabellen:** `cities` · `districts` (MULTIPOLYGON, hierarchisch: Bezirke + Ortsteile mit
`parent_id` → Bezirk; Regensburg: 18 Stadtbezirke + 37 Unterbezirke) · `data_sources` · `rent_data_points`
(Long-Format pro source × district × period × metric, ausschließlich auf
Bezirks-Granularität) · `crowdsourced_rents` (anonyme Opt-in-Submissions, RLS
public-read nur für `status='approved'`) · `berlin_wohnlagen` (≈401k
Adress-Punkte + Wohnlage + West/Ost, GiST-Index für KNN-Lookup).
Regensburg nutzt dieselben Tabellen (`city_id='regensburg'`, Zensus-Mieten als
`nettokaltmiete_eur_per_sqm`).
RLS aktiviert, public-read, Writes nur via admin-Client.

**RPCs:** `upsert_city/district/rent_data_point` · `get_districts_geojson(city_id)`
(GeoJSON, gefiltert auf `level='bezirk'` damit Heatmap die 12 Polygone behält
+ `rent_history`) · `find_district_by_point(city_id, lon, lat)` (`ST_Covers`
bevorzugt Ortsteil-Treffer, liefert zusätzlich `parent_district_*`; Rent-Join
läuft über den Parent-Bezirk) · `get_districts_overview(city_id, tolerance)`
(ST_Simplify-Geometrien; speist die SVG-Karten und mit 10 m Toleranz auch
`/api/karte/[stadt]`) · `submit_crowdsourced_rent` (Service-Role-only, insert
als pending) · `upsert_berlin_wohnlagen_batch` (Bulk-Ingest via JSONB).

**Region:** `vercel.json` legt die Server-Funktionen nach Frankfurt (`fra1`), neben
die Datenbank. Ohne die Datei laufen sie in Washington.

**Rendering-Strategie:** Alle öffentlichen Seiten und `/api/karte/[stadt]` sind statisch prerendert mit ISR (`revalidate` 1 h – 1 d).
Voraussetzung dafür ist `lib/supabase/static.ts` — ein Client **ohne**
`cookies()`, denn `cookies()` zwingt eine Route in dynamisches Rendering.
Für Server Actions und alles Auth-abhängige weiterhin `lib/supabase/server.ts`.

**Design-System.** Papier (hell) / Tinte (dunkel) als Neutrale, `--ember`
als einzige gesättigte UI-Farbe (= oberes Ende der Mietskala), Instrument
Serif via `.font-display` für Headlines, `.eyebrow` (Mono, Versalien) für
Labels, `.surface` für Karten, `.glass`/`.glass-strong` für Overlays.
Animationen: Hero per CSS (`animate-in`, kein Warten auf Hydration),
alles darunter per `Reveal`/`Stagger` (whileInView, einmalig). Farbskala
fix 6–21 €/m² über alle Jahre (`rent-color.ts`).

**Zeitreise.** Landing-Hero (`berlin-timelapse.tsx`) und Karte teilen die
Logik aus `lib/timeline.ts`. Auf der Karte gehen interpolierte Werte pro
Frame in MapLibre-*feature state* (`promoteId: "id"`); Paint liest
`coalesce(feature-state.rent, rent_median)`. Nichts davon re-rendert React
pro Frame.

**Eine Karte, zwei Detailstufen.** `/karte` ist die einzige interaktive
Karte und startet in der Deutschlandansicht — genau dem Bild, das die
Landing-Vorschau zeigt, aus der man kommt. Die Übergabe zwischen den Ebenen
passiert in einem schmalen Zoomband, damit sie als *eine* Geste lesbar ist:
die farbige Landesfläche teilt sich in ihre Bezirke.

| Zoom | Bundesländer | Bezirke | Beschriftung |
|---|---|---|---|
| < 6 | Fläche, klickbar | unsichtbar | keine |
| 6 – 8.0 | Fläche, klickbar | unsichtbar | Bundesländer |
| 8.0 – 8.4 | blenden aus | blenden ein | Übergang |
| > 8.4 | weg | Heatmap, klickbar | Bezirke |

Konstanten: `STATE_LABEL_ZOOM`, `SPLIT_START`, `SPLIT_END` (in `map/map-layers.ts`).
Beim Laden fliegt die Karte nach ~1 s von Deutschland nach Berlin. Berlin trägt den
Durchschnitt seiner Bezirks-Mediane in derselben Farbskala; Länder ohne
Daten bleiben neutral grau und sagen das beim Klick auch.
`interactiveLayerIds` schaltet mit: anklickbar ist immer nur, was man sehen
und treffen kann.

**Adress-Eingabe mit Vorschlägen.** `/check` nutzt Photon (Komoot,
OSM-basiert, für Type-ahead gebaut — Nominatim bittet ausdrücklich darum,
nicht dafür verwendet zu werden) über den eigenen Route Handler
`/api/adress-vorschlaege`. Der Proxy sorgt dafür, dass IP und halbfertige
Adresse nicht zu einem Dritten gehen. Zweistufig: Straßen-Treffer füllen den
Namen und lassen die Hausnummer folgen, Adress-Treffer schließen ab und
liefern `lat`/`lon` als Hidden Fields mit — der Server spart den
Geocode-Roundtrip und Tippfehler sind ausgeschlossen. Die Koordinaten kommen
vom Client, werden also gegen Berlins Bounding-Box geprüft, sonst
`locateAddress()` mit dem getippten Text.

**Getippte Adressen: prüfen statt raten.** `lib/address-match.ts` lässt einen Treffer
nur gelten, wenn Straße (ein Tippfehler je acht Buchstaben) und Hausnummer stimmen;
gleiche Adresse in mehreren Postleitzahlen → nachfragen. In Berlin kommt mit
Postleitzahl zuerst `berlin_wohnlagen` dran (`lib/data/address-catalogue.ts`), ganz
ohne Photon. Ohne Postleitzahl geht das nicht: der Index beginnt mit `plz`, sonst
läuft die Abfrage in den Statement-Timeout. **Photon nie in Serie abfragen**, nach ein
paar Dutzend Anfragen sperrt es die IP für Stunden; zum Testen `fetch` ersetzen.

**Plausibilitätsband für Beiträge.** `PLAUSIBLE_RENT_PER_SQM` (3–60 €/m²)
in `lib/data/crowdsourced.ts` und dieselbe Prüfung in
`submit_crowdsourced_rent` (Migration 0016). Nicht um ungewöhnliche Mieten
zu filtern — die sind der Sinn von Crowdsourcing — sondern um Werte
abzuweisen, die keine Miete sein können, bevor sie Moderationszeit kosten.

**Ergebnisseite: eine Antwort, dann der Kontext.** `/check` liefert zwei
Urteile, die sich regelmäßig widersprechen — der Marktmedian sagt, was
verlangt wird, der Mietspiegel, was zulässig ist. Eine Wohnung kann unter
dem Markt und trotzdem über der Mietpreisbremse liegen. Gleichwertig
nebeneinander gestellt liest sich das als Widerspruch, deshalb führt die
rechtlich relevante Aussage (Mietspiegel, sofern Baujahr angegeben), der
Marktwert folgt als Einordnung, und der Grund für die Lücke steht einmal in
Klartext im Block „Zwei Maßstäbe". Drei Karten statt vorher sechs, ohne dass
Information wegfällt.

**Beschriftung gehört uns.** `hideBasemapStateLabels()` schaltet die
Bundesland-Labels der Basemap ab (`label_state` in positron, `place_state`
in dark — deshalb Muster statt fester ID, und erneut bei jedem
`onStyleData`, weil ein Stilwechsel alle Layer neu aufbaut). Sonst stehen
zwei Beschriftungen übereinander: graue der Basemap, weiße von uns.
Der Landing-Hero zeigt die Zeitreise statt der früheren Deutschland-Vorschau;
Bezirke darin verlinken auf ihre Bezirksseite. Deshalb gibt es neben dem
einen Primär-CTA („Miete prüfen“) einen leisen Text-Link „Karte erkunden“.

**Theming:** Hell/Dunkel über eine `.dark`-Klasse auf `<html>`. Gesetzt wird
sie von einem Inline-Script im Root-Layout **vor dem ersten Paint** (sonst
Flash), `theme-toggle.tsx` spiegelt und kippt sie nur. Wer den Zustand
braucht, liest ihn synchron aus dem DOM — ein Effect, der erst nach dem
ersten Render korrigiert, lässt MapLibre mitten im Style-Laden umschalten.

## Konventionen & Regeln

1. **Migrations**: chronologisch in `supabase/migrations/`. Nach `Write` einer
   Migration auf User-Bestätigung warten ("Success. No rows returned"), dann erst
   weitermachen. Supabase CLI ist absichtlich noch nicht eingerichtet.
2. **Env-Vars**: `NEXT_PUBLIC_*` öffentlich ok, `SUPABASE_SECRET_KEY` server-only.
   Worktree braucht Symlink: `ln -s ../../../.env.local .env.local` vom
   Worktree-Root aus, danach Server-Restart.
3. **Daten-Quellen-Regel**: Nichts scrapen. Wenn nur per Scraping verfügbar —
   andere Quelle suchen oder Datenpunkt weglassen. UI zeigt immer Quelle + Lizenz.
4. **Push-Workflow**: User arbeitet auf Worktree-Branch, Push direkt nach main via
   `git push origin HEAD:main`. Kein PR-Step. Vercel deployt automatisch.
5. **Commits**: Conventional Commits (`feat:`, `fix:`, `chore:`, `refactor:`).
   Pro Roadmap-Schritt: `feat(phase-X.Y): kurze Zusammenfassung`.
6. **Sprache**: Deutsch in UI-Texten und mit User. English in Code-Kommentaren
   und Commit-Messages.
7. **Komponenten**: Server Components default, `"use client"` nur bei Bedarf.
   Functional, mit TypeScript-Props.
8. **Icons**: lucide-react. `Github`-Icon existiert nicht (Markenrecht raus) —
   stattdessen `Code2` oder Inline-SVG.
9. **Ingestion-Scripts sind idempotent**: Re-runs überschreiben in place.

→ **Bug-Lessons & Gotchas** (MapLibre-Property-Flattening, base-ui Button+Link,
Layout-Kollaps, Next.js-16-Caching): in meinem persistenten Memory gespeichert,
ich konsultiere sie wenn relevant.

## Befehle

```bash
npm run dev                       # Dev-Server (Turbopack), http://localhost:3000
npm run build                     # Production-Build (lokal vor Push verifizieren)
npm run lint                      # ESLint
npm run start                     # Production-Server (lokal nach build)
npm test                          # Unit-Tests (Vitest)
npm run test:e2e                  # Browser-Tests gegen Port 3100 (vorher build, ~4 Min,
                                  # einmalig: npx playwright install webkit firefox)
npm run lighthouse                # Lighthouse auf der Live-Seite
npm run drift-check               # gibt es neue Ausgaben der Quellen?

# Ingestion (idempotent, brauchen .env.local mit SUPABASE_SECRET_KEY)
npm run ingest:berlin-districts          # Geoportal Berlin → 12 Bezirke
npm run ingest:berlin-ortsteile          # Geoportal Berlin → 96 Ortsteile (parent_id = Bezirk)
npm run ingest:berlin-ibb                # IBB Wohnungsmarktbericht → 168 rent points
npm run ingest:berlin-wohnlagen          # WFS → ≈401k Adressen mit Wohnlage (~min)
npm run ingest:regensburg                # WFS + Zensus + BBSR (--dry-run zum Probieren)
npm run ingest:all                       # alle 5 nacheinander (auto-ingest-Workflow)
```

## Was beim Session-Start zu tun ist

1. `git status` + `git log -5` zur Orientierung
2. Status-Sektion oben zeigt was live ist und was als nächstes ansteht.
   Letzter Commit gibt zusätzlichen Hinweis.
3. User fragen, ob die Top-Priorität angegangen wird oder Sprung an andere Stelle
4. Konkreten Schritt aus [ROADMAP](docs/ROADMAP.md) nehmen, eigene Task-Liste
   bauen (`TaskCreate`/`TaskUpdate`), abarbeiten
5. Pro Schritt: Commit + `git push origin HEAD:main` + visuelle Verifikation
6. Vor Migrations-Anwendung auf User-Bestätigung warten

→ **Tiefe Recherche zu fertigen Features** (warum X gewählt, wie zusammengesetzt):
[docs/BUILD_EXPLANATION.md](docs/BUILD_EXPLANATION.md) — nur lesen wenn die
aktuelle Aufgabe etwas Gebautes erweitert oder anfasst.
