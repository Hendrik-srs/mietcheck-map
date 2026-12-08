import Link from "next/link";
import type { FeatureCollection, Geometry } from "geojson";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Database,
  Map as MapIcon,
  RefreshCw,
  Scale,
  ShieldCheck,
} from "lucide-react";

import { TrendFacts } from "@/components/charts/mini-charts";
import { RankingBars } from "@/components/charts/ranking-bars";
import { RentLinesChart } from "@/components/charts/rent-lines-chart";
import { BerlinTimelapse } from "@/components/landing/berlin-timelapse";
import { GermanyLocator } from "@/components/landing/germany-locator";
import { Pipeline } from "@/components/landing/pipeline";
import { RentGrid } from "@/components/regensburg/rent-grid";
import { YardstickChart } from "@/components/landing/yardstick-chart";
import { CountUp } from "@/components/motion/count-up";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import germanyStates from "@/lib/data/germany-states.json";
import { MIETSPIEGEL_EXAMPLE } from "@/lib/data/mietspiegel-example";
import {
  getRegensburgBundle,
  REGENSBURG_ASKED,
  REGENSBURG_CUSTOMARY,
  REGENSBURG_GRID,
  REGENSBURG_PAID,
} from "@/lib/data/regensburg";
import { getDistrictsOverview, getLandingStats } from "@/lib/data/overview";
import { getAllDataSources } from "@/lib/data/sources";
import { getRentTimeline } from "@/lib/data/timeline";
import { rentToColor } from "@/lib/rent-color";
import { buildDistrictShapes, buildGermanyLocator } from "@/lib/svg-shapes";
import { changePct, rankDistricts } from "@/lib/timeline";

/**
 * Prerender the landing page and refresh it hourly. The underlying data
 * only moves when the monthly auto-ingest runs, so serving a static page
 * costs nothing in freshness and keeps the first paint off the database.
 */
export const revalidate = 3600;

const NUM = new Intl.NumberFormat("de-DE");
const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default async function Home() {
  const [overview, stats, sources, timeline, regensburg] = await Promise.all([
    getDistrictsOverview("berlin"),
    getLandingStats(),
    getAllDataSources(),
    getRentTimeline("berlin"),
    getRegensburgBundle(),
  ]);

  const shapes = buildDistrictShapes(overview, 600);
  const locator = buildGermanyLocator(
    germanyStates as FeatureCollection<Geometry, { id: string; name: string }>,
    160,
  );

  const { years, cityMean } = timeline;
  const first = years[0];
  const last = years[years.length - 1];
  const totalChange = changePct(cityMean[first], cityMean[last]) ?? 0;
  const factor = cityMean[last] / cityMean[first];
  const ranking = rankDistricts(timeline, last);
  const top = ranking[0];
  const bottom = ranking[ranking.length - 1];
  const fastest = [...ranking].sort((a, b) => (b.change ?? 0) - (a.change ?? 0))[0];
  const series = Object.fromEntries(timeline.districts.map((d) => [d.id, d.values]));
  const baseline = Object.fromEntries(timeline.districts.map((d) => [d.id, d.values[first]]));

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main id="main">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden">
          <div
            className="bg-dot-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_70%_60%_at_70%_40%,black,transparent)]"
            aria-hidden
          />
          <div
            className="glow -top-80 right-[-26%] size-[1040px] dark:[--glow:17%]"
            aria-hidden
          />

          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-12 pb-20 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-14 lg:pt-20 lg:pb-28">
            <div className="animate-rise">
              <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-medium backdrop-blur">
                <span className="relative inline-flex size-2">
                  <span className="absolute inset-0 animate-pulse-ring rounded-full bg-ember motion-reduce:animate-none" />
                  <span className="relative inline-flex size-2 rounded-full bg-ember" />
                </span>
                Berlin und Regensburg · Mietspiegel 2026
              </p>

              <h1 className="font-display mt-6 text-[3.4rem] text-balance sm:text-7xl lg:text-[5.4rem]">
                Ist deine Miete <em className="text-ember-gradient pr-1">fair</em>?
              </h1>

              <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
                Seit {first} sind Berlins Angebotsmieten um{" "}
                <strong className="font-semibold text-foreground">
                  {Math.round(totalChange)} %
                </strong>{" "}
                gestiegen. MietCheck vergleicht deine Miete mit dem amtlichen
                Mietspiegel und dem Markt — adressgenau, in 30 Sekunden,
                ausschließlich aus offiziellen Quellen.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link
                  href="/check"
                  className="group inline-flex h-12 items-center gap-2.5 rounded-full bg-foreground px-7 text-[15px] font-medium text-background shadow-[0_10px_30px_-10px] shadow-foreground/40 transition-all hover:gap-3.5 hover:shadow-foreground/50"
                >
                  <Scale className="size-4" />
                  Miete prüfen
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/karte"
                  className="group inline-flex items-center gap-1.5 text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Karte erkunden
                  <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>

              <ul className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                {["Ohne Anmeldung", "Adresse wird nicht gespeichert", "Jeder Wert mit Quelle"].map(
                  (item) => (
                    <li key={item} className="inline-flex items-center gap-1.5">
                      <Check className="size-4 text-positive" />
                      {item}
                    </li>
                  ),
                )}
              </ul>
            </div>

            <div className="animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-1000 ease-out fill-mode-both [animation-delay:150ms]">
              <BerlinTimelapse
                width={shapes.width}
                height={shapes.height}
                shapes={shapes.shapes}
                series={series}
                years={years}
                cityMean={cityMean}
                inset={<GermanyLocator locator={locator} />}
              />
            </div>
          </div>
        </section>

        {/* ── Key figures ──────────────────────────────────────────────── */}
        <section className="border-y border-border/70 bg-card/60">
          <Stagger as="dl" className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 sm:px-6 lg:grid-cols-4">
            {[
              {
                value: (
                  <>
                    <CountUp value={stats.wohnlagenAddresses} />+
                  </>
                ),
                label: "Adressen mit amtlicher Wohnlage",
              },
              {
                value: <CountUp value={stats.bezirke + stats.ortsteile} />,
                label: `Geometrien: ${stats.bezirke} Bezirke, ${stats.ortsteile} Ortsteile`,
              },
              {
                value: (
                  <>
                    <CountUp value={years.length} /> Jahre
                  </>
                ),
                label: `Mietentwicklung ${first}–${last}`,
              },
              {
                value: (
                  <>
                    <CountUp value={stats.sources} />
                    <span className="text-muted-foreground"> / 0</span>
                  </>
                ),
                label: "offizielle Quellen / gescrapte Werte",
              },
            ].map(({ value, label }) => (
              <StaggerItem key={label}>
                <dt className="font-mono text-3xl font-medium tracking-tight tabular-nums sm:text-4xl">
                  {value}
                </dt>
                <dd className="mt-2 text-sm text-muted-foreground">{label}</dd>
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        {/* ── 01 Story ─────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-32">
          <Reveal className="max-w-3xl">
            <p className="eyebrow">01 — Die Entwicklung</p>
            <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
              {factor >= 2 ? "Mehr als doppelt" : `${factor.toLocaleString("de-DE", { maximumFractionDigits: 1 })}-mal`}{" "}
              so teuer wie {first}.
            </h2>
            <p className="mt-6 text-lg text-pretty text-muted-foreground">
              Im Mittel der Bezirke stieg die Angebotsmiete von{" "}
              <Num>{EUR2.format(cityMean[first])} €</Num> auf{" "}
              <Num>{EUR2.format(cityMean[last])} €</Num> pro Quadratmeter.{" "}
              {fastest.id === top.id ? (
                <>
                  {top.name} ist heute am teuersten (<Num>{EUR2.format(top.value)} €</Num>) und
                  hat zugleich am stärksten zugelegt:{" "}
                  <Num ember>+{Math.round(top.change ?? 0)} %</Num>. Am günstigsten bleibt{" "}
                  {bottom.name} mit <Num>{EUR2.format(bottom.value)} €</Num>.
                </>
              ) : (
                <>
                  Am teuersten ist heute {top.name} mit <Num>{EUR2.format(top.value)} €</Num>, am
                  günstigsten {bottom.name} — und am stärksten zugelegt hat {fastest.name}:{" "}
                  <Num ember>+{Math.round(fastest.change ?? 0)} %</Num>.
                </>
              )}
            </p>
          </Reveal>

          <div className="mt-14 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Reveal className="surface flex flex-col gap-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                <p className="text-sm font-semibold">Angebotsmiete je Bezirk, € / m²</p>
                <p className="text-xs text-muted-foreground">Bewegen zum Ablesen · Linie antippen</p>
              </div>
              <RentLinesChart
                timeline={timeline}
                height={500}
                annotations={[
                  { year: 2015, label: "Mietpreisbremse" },
                  { year: 2020, label: "Mietendeckel" },
                ]}
              />
              <div className="mt-auto">
                <TrendFacts values={cityMean} years={years} dipNote={{ 2020: "Mietendeckel" }} />
              </div>
            </Reveal>
            <Reveal className="surface p-4 sm:p-6" delay={0.1}>
              <div className="mb-3 flex items-baseline justify-between gap-2 px-2">
                <p className="text-sm font-semibold">Ranking {last}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="inline-block h-3 w-0.5 rounded-full bg-foreground/70" /> Stand {first}
                </p>
              </div>
              <RankingBars ranking={ranking} baseline={baseline} firstYear={first} />
            </Reveal>
          </div>
        </section>

        {/* ── 02 Two yardsticks ────────────────────────────────────────── */}
        <section className="border-y border-border/70 bg-muted/40">
            <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 sm:py-32 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-16">
              <Reveal>
                <p className="eyebrow">02 — Markt gegen Recht</p>
                <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
                  Was verlangt wird, ist nicht, was zulässig ist.
                </h2>
                <p className="mt-6 text-lg text-pretty text-muted-foreground">
                  Inserate zeigen den Markt. Für die Mietpreisbremse zählt aber
                  der Mietspiegel — und der hängt an deiner Adresse, dem
                  Baujahr und der Wohnungsgröße. Deshalb prüft MietCheck beides
                  und sagt dir, welche Zahl für dich zählt.
                </p>
                <ul className="mt-8 grid gap-3 text-sm">
                  {[
                    `Wohnlage aus über ${NUM.format(stats.wohnlagenAddresses)} amtlich klassifizierten Adressen`,
                    `Passende Zeile aus ${stats.mietspiegelRows} Mietspiegel-Feldern`,
                    "Markt-Median deines Bezirks als Einordnung",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-ember-soft">
                        <Check className="size-3 text-ember" />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/check"
                  className="group mt-9 inline-flex h-11 items-center gap-2 rounded-full border border-foreground/15 bg-card px-5 text-sm font-medium shadow-sm transition-all hover:border-foreground/30 hover:gap-3"
                >
                  Eigene Miete einordnen
                  <ArrowRight className="size-4" />
                </Link>
              </Reveal>
              <Reveal delay={0.1}>
                <YardstickChart example={MIETSPIEGEL_EXAMPLE} marketMean={cityMean[last]} marketYear={last} />
              </Reveal>
            </div>
        </section>

        {/* ── 03 Regensburg ────────────────────────────────────────────── */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-24 sm:px-6 sm:pt-32 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16">
          <Reveal className="surface order-last p-5 sm:p-7 lg:order-first">
            <RentGrid shapes={regensburg.shapes} />
          </Reveal>
          <Reveal delay={0.1}>
            <p className="eyebrow">03 — Die zweite Stadt</p>
            <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
              Regensburg, auf 100 Meter genau.
            </h2>
            <p className="mt-6 text-lg text-pretty text-muted-foreground">
              Hier zeigt die Karte nicht Inserate, sondern was Mieter wirklich zahlen:{" "}
              {NUM.format(REGENSBURG_GRID.cells.length)} Zellen aus dem Zensus{" "}
              {REGENSBURG_PAID.year}. Dazu rechnet der Mietspiegel 2026 mit Lage, Baujahr
              und Ausstattung.
            </p>
            <dl className="mt-8 grid grid-cols-3 gap-4 border-y border-border py-5">
              {[
                ["gezahlt", REGENSBURG_PAID],
                ["ortsüblich", REGENSBURG_CUSTOMARY],
                ["verlangt", REGENSBURG_ASKED],
              ].map(([label, figure]) => {
                const { value, year } = figure as { value: number; year: number };
                return (
                  <div key={label as string}>
                    <dt className="text-xs text-muted-foreground">
                      {label as string} {year}
                    </dt>
                    <dd className="mt-1 font-mono text-2xl font-medium tabular-nums sm:text-3xl">
                      {EUR2.format(value)} €
                    </dd>
                  </div>
                );
              })}
            </dl>
            <Link
              href="/regensburg"
              className="group mt-8 inline-flex h-11 items-center gap-2 rounded-full border border-foreground/15 bg-card px-5 text-sm font-medium shadow-sm transition-all hover:gap-3 hover:border-foreground/30"
            >
              Regensburg ansehen
              <ArrowRight className="size-4" />
            </Link>
          </Reveal>
        </section>

        {/* ── 04 Tools ─────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-32">
          <Reveal className="max-w-2xl">
            <p className="eyebrow">04 — Werkzeuge</p>
            <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
              Von ganz Deutschland bis zur Hausnummer.
            </h2>
          </Reveal>

          <Stagger className="mt-14 grid gap-5 md:grid-cols-6 md:grid-rows-[auto_auto]">
            {/* Check — the hero tile */}
            <StaggerItem className="md:col-span-3 md:row-span-2">
              <Link
                href="/check"
                className="group relative flex h-full min-h-[22rem] flex-col justify-between overflow-hidden rounded-[1.75rem] bg-foreground p-7 text-background sm:p-9"
              >
                <div
                  className="pointer-events-none absolute -right-24 -bottom-24 size-80 rounded-full bg-ember/40 blur-3xl transition-transform duration-700 group-hover:scale-125"
                  aria-hidden
                />
                <div className="relative">
                  <Scale className="size-7 text-ember" strokeWidth={1.6} />
                  <h3 className="font-display mt-5 text-4xl">Fairness-Check</h3>
                  <p className="mt-3 max-w-sm text-pretty text-background/70">
                    Adresse tippen, Fläche und Kaltmiete eintragen. Das Ergebnis
                    zeigt Vergleichsmiete, Markt und jeden Rechenschritt.
                  </p>
                </div>
                {/* Mini result preview */}
                <div className="relative mt-8 rounded-2xl bg-background/[0.07] p-4 ring-1 ring-background/10 backdrop-blur">
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-2xl tabular-nums">13,71 €/m²</span>
                    <span className="rounded-full bg-background/15 px-2.5 py-0.5 text-xs font-medium">
                      über der Spanne
                    </span>
                  </div>
                  <div className="relative mt-4 h-2 rounded-full bg-gradient-to-r from-positive/50 via-caution/50 to-ember/60">
                    <span className="absolute top-1/2 left-[96%] size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-background ring-2 ring-ember transition-transform duration-500 group-hover:scale-125" />
                  </div>
                  <div className="mt-2 flex justify-between font-mono text-[10px] text-background/85">
                    <span>untere Spanne</span>
                    <span>Mittel</span>
                    <span>obere Spanne</span>
                  </div>
                </div>
                <span className="relative mt-6 inline-flex items-center gap-2 text-sm font-medium">
                  Miete prüfen
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </StaggerItem>

            {/* Map */}
            <StaggerItem className="md:col-span-3">
              <Link href="/karte" className="surface group flex h-full items-center gap-6 overflow-hidden p-6 transition-colors hover:border-foreground/25 sm:p-7">
                <div className="min-w-0 flex-1">
                  <MapIcon className="size-6 text-ember" strokeWidth={1.6} />
                  <h3 className="mt-4 text-xl font-semibold tracking-tight">Interaktive Karte</h3>
                  <p className="mt-2 text-sm text-pretty text-muted-foreground">
                    Von der Deutschland-Übersicht in die Bezirke, mit
                    Ranking und Details. Für Berlin mit Zeitregler {first}–{last}.
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium">
                    Karte öffnen
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
                <svg
                  viewBox={`0 0 ${shapes.width} ${shapes.height.toFixed(0)}`}
                  className="hidden w-36 shrink-0 transition-transform duration-700 group-hover:scale-110 group-hover:rotate-[-3deg] sm:block"
                  aria-hidden
                >
                  {shapes.shapes.map((s) => (
                    <path
                      key={s.id}
                      d={s.d}
                      fill={rentToColor(series[s.id]?.[last])}
                      stroke="var(--card)"
                      strokeWidth={3}
                      fillRule="evenodd"
                    />
                  ))}
                </svg>
              </Link>
            </StaggerItem>

            {/* Districts */}
            <StaggerItem className="md:col-span-2">
              <Link href="/bezirke" className="surface group flex h-full flex-col p-6 transition-colors hover:border-foreground/25">
                <p className="font-mono text-4xl font-medium tabular-nums">12</p>
                <h3 className="mt-2 font-semibold tracking-tight">Bezirksseiten</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Verlauf, Rang und Vergleich je Bezirk.
                </p>
                <ArrowUpRight className="mt-auto size-5 self-end pt-1 text-muted-foreground transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
              </Link>
            </StaggerItem>

            {/* Sources */}
            <StaggerItem className="md:col-span-1">
              <Link href="/quellen" className="surface group flex h-full flex-col p-6 transition-colors hover:border-foreground/25">
                <ShieldCheck className="size-6 text-positive" strokeWidth={1.6} />
                <h3 className="mt-4 font-semibold tracking-tight">Quellen</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">Lizenz &amp; Stand je Wert.</p>
                <ArrowUpRight className="mt-auto size-5 self-end pt-1 text-muted-foreground transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
              </Link>
            </StaggerItem>
          </Stagger>
        </section>

        {/* ── 05 Under the hood ────────────────────────────────────────── */}
        <section className="relative overflow-hidden border-y border-border/70 bg-card/60">
          <div
            className="bg-dot-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,transparent,black_30%,black_70%,transparent)]"
            aria-hidden
          />
          <div className="relative mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-32">
            <Reveal className="max-w-2xl">
              <p className="eyebrow">05 — Unter der Haube</p>
              <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
                Vom amtlichen PDF bis auf deinen Bildschirm.
              </h2>
              <p className="mt-6 text-lg text-pretty text-muted-foreground">
                Eine automatisierte Pipeline hält die Daten aktuell — ohne
                Server, ohne laufende Kosten, und ohne einen einzigen
                gescrapten Wert.
              </p>
            </Reveal>
            <div className="mt-16">
              <Pipeline />
            </div>
            <Link
              href="/projekt"
              className="group mt-14 inline-flex h-11 items-center gap-2 rounded-full border border-foreground/15 bg-card px-5 text-sm font-medium shadow-sm transition-all hover:gap-3 hover:border-foreground/30"
            >
              Wie es funktioniert, Schritt für Schritt
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>

        {/* ── 06 Sources & roadmap ─────────────────────────────────────── */}
        <section className="mx-auto grid max-w-6xl gap-14 px-4 py-24 sm:px-6 sm:py-32 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <p className="eyebrow">06 — Datenherkunft</p>
            <h2 className="font-display mt-4 text-4xl text-balance sm:text-5xl">
              Jeder Wert hat eine Quelle.
            </h2>
            <Stagger as="ul" className="mt-8 grid gap-2.5">
              {sources.map((source) => (
                <StaggerItem
                  as="li"
                  key={source.id}
                  className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm"
                >
                  <Database className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="font-medium">{source.name}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {source.publisher}
                      {source.license ? ` · ${source.license.split("—")[0].trim()}` : ""}
                    </span>
                  </span>
                </StaggerItem>
              ))}
            </Stagger>
            <div className="mt-6 flex flex-col gap-2.5 text-sm">
              <Link href="/quellen" className="group inline-flex items-center gap-1.5 font-medium">
                Alle Quellen mit Lizenz und Stand
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <RefreshCw className="size-3.5" />
                Automatisch aktualisiert, monatlich per GitHub Actions
              </span>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <p className="eyebrow">07 — Roadmap</p>
            <h2 className="font-display mt-4 text-4xl text-balance sm:text-5xl">
              Zwei Städte sind der Anfang.
            </h2>
            <ol className="relative mt-8 grid gap-0 border-l border-border pl-6">
              {[
                { state: "live", text: `Karte mit Zeitregler ${first}–${last} und Bezirks-Ranking` },
                { state: "live", text: "Fairness-Check mit Mietspiegel 2026 und Ausstattung" },
                { state: "live", text: `${stats.bezirke} Bezirksseiten mit Verlauf und Vergleich` },
                { state: "live", text: "Regensburg mit 100-Meter-Karte und eigenem Mietspiegel-Modell" },
                { state: "live", text: "Monatlicher Import, tägliche Prüfung auf neue Ausgaben" },
                { state: "next", text: "Hamburg, München und Köln" },
                { state: "next", text: "Anonyme Community-Mieten in Karte und Ergebnis" },
              ].map((item) => (
                <li key={item.text} className="relative pb-5 last:pb-0">
                  <span
                    className={`absolute top-1 -left-[1.95rem] inline-flex size-3.5 items-center justify-center rounded-full ring-4 ring-background ${
                      item.state === "live"
                        ? "bg-positive"
                        : item.state === "next"
                          ? "bg-ember"
                          : "border border-border bg-card"
                    }`}
                  />
                  <p className="text-sm">
                    <span
                      className={`mr-2 font-mono text-[10px] tracking-wider uppercase ${
                        item.state === "live"
                          ? "text-positive"
                          : item.state === "next"
                            ? "text-ember"
                            : "text-muted-foreground"
                      }`}
                    >
                      {item.state === "live" ? "Live" : item.state === "next" ? "Als Nächstes" : "Später"}
                    </span>
                    {item.text}
                  </p>
                </li>
              ))}
            </ol>
          </Reveal>
        </section>

        {/* ── Closing CTA ──────────────────────────────────────────────── */}
        <section className="px-4 pb-24 sm:px-6">
          <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-foreground px-6 py-16 text-center text-background sm:px-12 sm:py-20">
            <div
              className="glow inset-x-0 -bottom-72 mx-auto h-[36rem] w-full [--glow:55%]"
              aria-hidden
            />
            <div className="relative">
              <h2 className="font-display text-5xl text-balance sm:text-7xl">
                Zahlst du zu viel?
              </h2>
              <p className="mx-auto mt-5 max-w-md text-pretty text-background/70">
                Finde es in 30 Sekunden heraus. Kostenlos, ohne Anmeldung, und
                deine Adresse wird nicht gespeichert.
              </p>
              <Link
                href="/check"
                className="group mt-9 inline-flex h-12 items-center gap-2.5 rounded-full bg-background px-7 text-[15px] font-medium text-foreground transition-all hover:gap-3.5"
              >
                Jetzt Miete prüfen
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

/** An inline figure in running text: tabular, never broken across lines. */
function Num({ children, ember = false }: { children: React.ReactNode; ember?: boolean }) {
  return (
    <span className={`font-semibold whitespace-nowrap tabular-nums ${ember ? "text-ember" : "text-foreground"}`}>
      {children}
    </span>
  );
}
