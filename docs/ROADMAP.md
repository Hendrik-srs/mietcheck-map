# MietCheck Map — Roadmap (offene Phasen)

> Status der **fertigen** Phasen → siehe [BUILD_EXPLANATION.md](BUILD_EXPLANATION.md).
> Aktueller Top-Level-Stand + Prioritäten → siehe [`../CLAUDE.md`](../CLAUDE.md).

Diese Datei beschreibt alle offenen Roadmap-Schritte im Detail. Pro Schritt:
Ziel, geplante Umsetzung, ggf. Abhängigkeiten.

---

## Phase 2 — Datenpipeline (offene Schritte)

### Schritt 2.1b — Berliner Ortsteile *(live ✅)*
- ✅ 96 Ortsteil-Polygone aus dem Geoportal Berlin (`lor_ortsteile.geojson`)
  in `districts` mit `level='ortsteil'` und `parent_id` → Bezirk
- ✅ `find_district_by_point` bevorzugt Ortsteil-Match und liefert
  Parent-Bezirk mit; Rent-Join läuft weiter über den Bezirk
- ✅ `get_districts_geojson` filtert auf `level='bezirk'`, damit die Heatmap
  bei den 12 Bezirken bleibt
- ✅ `/check` zeigt zusätzliche "Ortsteil"-Zeile in den Eingabe-Details

### Schritt 2.2b — Berliner Mietspiegel *(live ✅, seit Dez. 2026 Ausgabe 2026)*
- ✅ 189 Tabellenzeilen aus dem amtlichen PDF, per Skript ausgelesen
  (`scripts/extract/berlin-mietspiegel.ts`) und eingecheckt
- ✅ Wohnlagen-Adressen aus dem Geoportal-WFS (400.505, dl-de-zero-2.0)
- ✅ West/Ost für Baujahre 1973–1990 aus dem Adresskatalog statt Schätzung
  je Bezirk
- Optional: Adressen löschen, die nur im Katalog 2024 standen (die alten
  Zeilen bleiben beim Upsert liegen; betrifft nur Häuser, die es im Katalog
  2026 nicht mehr gibt)

### Schritt 2.3 — Destatis-Trend-Daten *(optional)*
- Destatis GENESIS-API: Verbraucherpreisindex Wohnen, monatlich
- Aktuell verzichtbar, weil IBB-Historie 2012–2025 alles liefert
- Sinnvoll falls Multi-City: Destatis-Daten gibt's bundesweit

### Schritt 2.4 — Auto-Ingestion via GitHub Actions *(live ✅)*
- ✅ `auto-ingest.yml` — monatlich am 4. um 02:30 UTC läuft `npm run ingest:all`
  (Districts, Wohnlagen, IBB, Mietspiegel). Idempotent, partielle Erfolge ok
- ✅ Täglicher Drift-Check (`scripts/drift-check.mjs`): fragt Berliner
  Datenregister, IBB und Regensburg nach neueren Ausgaben. Jede Prüfung muss
  zuerst die genutzte Ausgabe finden, sonst schlägt der Lauf fehl
- ✅ Failure-Mode: Job-Failure öffnet automatisch Issue mit Run-URL — kein
  externer Service, keine Kosten
- ✅ Manuell triggerbar via workflow_dispatch (Ingest oder Drift-Check)
- **Setup-Schritt**: Repo-Secrets `NEXT_PUBLIC_SUPABASE_URL` und
  `SUPABASE_SECRET_KEY` einmalig anlegen

---

## Phase 3 — Karte (Restpunkte)

### Schritt 3.4 (Restpunkte)
- **p25/p75-Spanne** im Detail-Sheet — IBB liefert sie nicht, also entweder
  warten auf andere Quelle oder weglassen
- ~~**Mobile-Bottom-Sheet**~~ ✅ — eigenes nicht-modales Panel, mobil als
  Bottom-Sheet mit Swipe-to-close (Dezember 2026)

### Schritt 3.5 — Stadt-Wechsel-UI *(live ✅)*
- ✅ Städte-Menü auf der Karte, Umschalter im Check, `?stadt=regensburg`

---

## Phase 4 — Fairness-Check (Restpunkte)

### Schritt 4.5 — Anonymisiert in der Datenbank speichern *(MVP live ✅)*
- ✅ Tabelle `crowdsourced_rents` (Migration 0008): `district_id`, `size_sqm`,
  `monthly_rent_eur`, `building_age_bracket`, `status`, `submitted_at` —
  KEINE Adresse, keine E-Mail, keine User-ID, keine IP
- ✅ Opt-in-Checkbox im Form mit DSGVO-Hinweis + Baualter-Select (optional)
- ✅ Moderations-Flow: Submissions starten als `pending`, sind nicht public
  lesbar; Review im Supabase-Studio durch Status-Flip auf `approved`
- ✅ RLS: public-read nur für `status='approved'`; Inserts ausschließlich
  über Service-Role-RPC `submit_crowdsourced_rent`

**Offene Folgeschritte (nach Volumen):**
- Verdict-Logik um Mietspiegel-Werte erweitern, sobald 2.2b läuft
- Approved-Submissions in Karte/Verdict einfließen lassen (z.B. Median-Tooltip
  ergänzen sobald n ≥ x pro Bezirk erreicht ist)
- Optional: Ergebnis-PDF-Export, Share-fähiges OG-Image (`next/og`)
- Optional später: Admin-UI für Moderation statt Supabase-Studio

---

## Phase 5 — Trends & Polish (Restpunkte)

### Schritt 5.2 (Restpunkte)
- ✅ Vergleich aller Bezirke als `/bezirke` (Linien-Chart mit Hover,
  Karten, Sparklines) und Verlauf je Bezirk auf `/bezirk/[slug]`
- Offen: frei wählbarer Multi-Bezirk-Vergleich (2–4 Bezirke überlagern)

### Schritt 5.3 — SEO-Bezirks-Seiten *(live ✅)*
- ✅ `/bezirk/[slug]` mit `generateStaticParams` für alle 12 Berliner
  Bezirke; build-time-known slug→name Mapping in `src/lib/slugs.ts`
- ✅ Inhalt: aktueller Median + Vergleich zum Stadt-Durchschnitt +
  RentHistoryChart + Quellen-Box + interne Links zu Karte/Check
- ✅ Strukturierte Daten als `schema.org/Place` (JSON-LD inline)
- ✅ Dynamisches OG-Image via `next/og` (`opengraph-image.tsx`) pro Bezirk
- ✅ Sitemap-Erweiterung um alle Bezirks-URLs
- ✅ Bezirks-Footer-Liste auf Landing-Page für interne Verlinkung

### Schritt 5.4 — Quellen-Transparenz-Seite *(live ✅)*
- ✅ Route `/quellen` mit Liste aller `data_sources` aus der DB, gruppiert
  nach `source_type` (Marktbericht, Mietspiegel, Open Data, …)
- ✅ Pro Quelle: Name, Herausgeber, Lizenz, reference_date, fetched_at,
  Notes, Original-Link
- ✅ Lizenz-Erklärung (dl-de-zero-2.0, §5 UrhG) am Fuß
- ✅ Globaler SiteHeader-Link auf jeder Seite

---

## Phase 6 — Weitere Städte

**Live:** Berlin, Regensburg (Dez. 2026).

**Was eine neue Stadt braucht** (Muster: Regensburg):
1. Eintrag in `src/lib/cities.ts`
2. Mietspiegel-Modul in `src/lib/mietspiegel/`, das eine `RentReference`
   liefert, samt Test gegen die Rechenbeispiele der Broschüre
3. Ingest-Skript für Grenzen und Mieten; der Zensus (100-m-Gitter) und die
   BBSR-Angebotsmieten gibt es bundesweit, `scripts/ingest/regensburg.ts`
   lässt sich dafür verallgemeinern
4. Vergleichsfunktion in `src/app/check/actions.ts`, Merkmalfelder in
   `feature-fields.tsx`, Metrik in `map-panels.tsx`

**Datenlage (geprüft Dez. 2026):**

| Stadt | Mietspiegel | Offene Punkte |
|---|---|---|
| Hamburg | Mietenspiegel 2025, städtisch, Tabelle wie Berlin | Wohnlagenverzeichnis: Lizenz und maschinenlesbares Format klären |
| München | städtisch | Lage steckt im Online-Rechner; offene Daten dazu klären |
| Köln | nicht geprüft | Herausgeber und Lizenz klären |
| Düsseldorf | **von Mieterverein und Haus & Grund**, keine offene Lizenz erkennbar | verworfen |

Angebotsmieten je Bezirk als offene Zeitreihe haben wir nur für Berlin
gefunden (IBB).

---

## Phase 7 — Monetarisierung *(optional)*

In Reihenfolge der Realisierbarkeit:

1. **Premium-PDF-Report** für Mieter — detaillierte Bewertung,
   Senkungs-Anspruch-Berechnung, Anwalts-Vorlage. Preis 5–15 € via Stripe.
2. **Affiliate** — Mieterverein-Mitgliedschaften, Mietrechts-Anwälte
3. **API-Access** — für Journalisten, Forscher, Makler. Tiered Pricing.
4. **White-Label** für Wohnungsbau-Genossenschaften

**Vor Monetarisierung notwendig:**
- Impressum, Datenschutzerklärung, AGB pflegen
- Anwalts-Konsultation für Mietpreisbremsen-Berechnung empfehlenswert
  (Disclaimer-Stärke, Haftungsfrage)
- Cloudflare Pages als Backup falls Vercel Hobby restriktiver wird
  (kein "non-commercial only"-Constraint dort)

---

## Aktuelle Top-Prioritäten

(Quelle: [`../CLAUDE.md`](../CLAUDE.md) Status-Sektion)

1. **Phase 6** — nächste Stadt (Hamburg zuerst, Datenlage siehe oben)
2. **Phase 4.5+** — Crowdsourced-Mieten in Karte/Verdict, sobald Volumen da
3. **Zensus-Raster auch für Berlin** — gleiche Quelle, aber rund 15-mal so
   viele Zellen; bräuchte Kacheln statt eines SVG
4. **Phase 7** — Monetarisierung (PDF-Report, Affiliate, API-Access)
