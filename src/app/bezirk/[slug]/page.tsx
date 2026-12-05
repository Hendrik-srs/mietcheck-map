import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronRight, Map as MapIcon, Scale } from "lucide-react";

import { DistrictMiniMap, TrendFacts } from "@/components/charts/mini-charts";
import { RankingBars } from "@/components/charts/ranking-bars";
import { RentLinesChart } from "@/components/charts/rent-lines-chart";
import { CountUp } from "@/components/motion/count-up";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getBerlinBundle } from "@/lib/data/berlin";
import { BERLIN_BEZIRKE, bezirkNameForSlug } from "@/lib/slugs";
import { cagrPct, changePct, rankDistricts } from "@/lib/timeline";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mietcheck-map.vercel.app";

// Underlying data only changes after the monthly ingestion run.
export const revalidate = 86400;

export async function generateStaticParams() {
  return BERLIN_BEZIRKE.map(({ slug }) => ({ slug }));
}

interface Params {
  slug: string;
}

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const NUM = new Intl.NumberFormat("de-DE");
const signed = (v: number, digits = 0) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("de-DE", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })}`;

async function loadBezirk(slug: string) {
  const name = bezirkNameForSlug(slug);
  if (!name) return null;
  const bundle = await getBerlinBundle();
  const series = bundle.timeline.districts.find((d) => d.name === name);
  if (!series) return null;
  return { name, series, ...bundle };
}

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const bezirk = await loadBezirk(slug);
  if (!bezirk) return { title: "Bezirk nicht gefunden" };
  const { name, series, timeline } = bezirk;
  const last = timeline.years[timeline.years.length - 1];
  const value = series.values[last];
  const text =
    value != null
      ? `Angebotsmiete in ${name} ${last}: ${EUR2.format(value)} €/m². Verlauf seit ${timeline.years[0]}, Rang unter den 12 Bezirken und Vergleich mit Berlin — aus offiziellen Quellen.`
      : `Mietpreise in ${name} — aus offiziellen Quellen.`;
  return {
    title: `Mieten in ${name}`,
    description: text,
    alternates: { canonical: `${SITE_URL}/bezirk/${slug}` },
    openGraph: { title: `Mieten in ${name} · MietCheck Map`, description: text, url: `${SITE_URL}/bezirk/${slug}`, type: "article" },
  };
}

export default async function BezirkPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const bezirk = await loadBezirk(slug);
  if (!bezirk) notFound();

  const { name, series, timeline, shapes, rentSource } = bezirk;
  const { years, cityMean } = timeline;
  const first = years[0];
  const last = years[years.length - 1];
  const value = series.values[last];
  const ranking = rankDistricts(timeline, last);
  const rank = ranking.find((r) => r.id === series.id)?.rank ?? null;
  const change = changePct(series.values[first], value);
  const cagr = cagrPct(series.values[first], value, last - first);
  const vsCity = changePct(cityMean[last], value);
  const sample = series.sampleSizes[last];
  const latestValues = Object.fromEntries(timeline.districts.map((d) => [d.id, d.values[last]]));
  const baseline = Object.fromEntries(timeline.districts.map((d) => [d.id, d.values[first]]));
  const idx = BERLIN_BEZIRKE.findIndex((b) => b.slug === slug);
  const prev = BERLIN_BEZIRKE[(idx - 1 + BERLIN_BEZIRKE.length) % BERLIN_BEZIRKE.length];
  const next = BERLIN_BEZIRKE[(idx + 1) % BERLIN_BEZIRKE.length];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Place",
        name,
        address: { "@type": "PostalAddress", addressLocality: name, addressRegion: "Berlin", addressCountry: "DE" },
        containedInPlace: { "@type": "City", name: "Berlin" },
        url: `${SITE_URL}/bezirk/${slug}`,
      },
      {
        "@type": "Dataset",
        name: `Angebotsmieten ${name} ${first}–${last}`,
        description: `Median-Angebotsmiete (nettokalt, €/m²) für ${name}, jährlich ${first}–${last}.`,
        temporalCoverage: `${first}/${last}`,
        spatialCoverage: `${name}, Berlin`,
        creator: rentSource ? { "@type": "Organization", name: rentSource.publisher } : undefined,
        isBasedOn: rentSource?.source_url ?? undefined,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Start", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Bezirke", item: `${SITE_URL}/bezirke` },
          { "@type": "ListItem", position: 3, name, item: `${SITE_URL}/bezirk/${slug}` },
        ],
      },
    ],
  };

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <script
        type="application/ld+json"
        // Static JSON, generated server-side from trusted DB values.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <main id="main" className="flex-1">
        {/* ── Hero ───────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden border-b border-border/70">
          <div className="bg-dot-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_60%_70%_at_80%_50%,black,transparent)]" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:pt-14 lg:pb-20">
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 fill-mode-both">
              <nav aria-label="Brotkrumen" className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/bezirke" className="transition-colors hover:text-foreground">
                  Bezirke
                </Link>
                <ChevronRight className="size-3.5" />
                <span className="text-foreground">{name}</span>
              </nav>
              <h1 className="font-display mt-5 text-6xl text-balance sm:text-7xl">{name}</h1>
              {value != null && (
                <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
                  Wer hier {last} eine Wohnung sucht, zahlt im Median{" "}
                  <strong className="font-semibold whitespace-nowrap tabular-nums text-foreground">{EUR2.format(value)} €</strong>{" "}
                  pro Quadratmeter{rank ? <> — Platz {rank} von {ranking.length} in Berlin</> : null}
                  {change != null ? (
                    <>
                      , <span className="font-semibold whitespace-nowrap tabular-nums text-ember">{signed(change)} %</span> seit {first}
                    </>
                  ) : null}
                  .
                </p>
              )}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/check"
                  className="group inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-all hover:gap-3"
                >
                  <Scale className="size-4" />
                  Eigene Miete prüfen
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/karte"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-medium transition-colors hover:border-foreground/30"
                >
                  <MapIcon className="size-4" />
                  Auf der Karte
                </Link>
              </div>
            </div>
            <div className="mx-auto w-full max-w-md animate-in fade-in zoom-in-95 duration-1000 fill-mode-both [animation-delay:150ms]">
              <DistrictMiniMap shapes={shapes} highlightId={series.id} values={latestValues} />
            </div>
          </div>
        </section>

        {/* ── Key figures ────────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <Stagger as="dl" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              {
                label: `Median ${last}`,
                value: value != null ? <><CountUp value={value} decimals={2} /> €</> : "—",
                note: "pro m² nettokalt",
              },
              {
                label: `Seit ${first}`,
                value: change != null ? <>{change > 0 ? "+" : ""}<CountUp value={change} /> %</> : "—",
                note: cagr != null ? `≈ ${signed(cagr, 1)} % pro Jahr` : "",
                tone: "ember" as const,
              },
              {
                label: "Gegenüber Berlin",
                value: vsCity != null ? `${signed(vsCity, 1)} %` : "—",
                note: `Ø der Bezirke ${EUR2.format(cityMean[last])} €`,
              },
              {
                label: "Stichprobe",
                value: sample != null ? <CountUp value={sample} /> : "—",
                note: `Online-Inserate ${last}`,
              },
            ].map((kpi) => (
              <StaggerItem key={kpi.label} className="surface p-5">
                <dt className="text-xs text-muted-foreground">{kpi.label}</dt>
                <dd className={`mt-2 font-mono text-3xl font-medium tracking-tight tabular-nums ${kpi.tone === "ember" ? "text-ember" : ""}`}>
                  {kpi.value}
                </dd>
                {kpi.note && <p className="mt-1 text-xs text-muted-foreground">{kpi.note}</p>}
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        {/* ── Charts ─────────────────────────────────────────────────── */}
        <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-20 sm:px-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Reveal className="surface flex flex-col gap-4 p-4 sm:p-6">
            <div className="px-1">
              <p className="font-semibold">{name} im Vergleich</p>
              <p className="text-xs text-muted-foreground">
                Angebotsmiete €/m² · <span className="text-ember">Ø Berlin</span> · übrige Bezirke grau
              </p>
            </div>
            <RentLinesChart timeline={timeline} highlightId={series.id} height={500} />
            <div className="mt-auto">
              <TrendFacts values={series.values} years={years} dipNote={{ 2020: "Mietendeckel" }} />
            </div>
          </Reveal>
          <Reveal className="surface p-4 sm:p-6" delay={0.1}>
            <div className="mb-3 flex items-baseline justify-between px-2">
              <p className="font-semibold">Ranking {last}</p>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="inline-block h-3 w-0.5 rounded-full bg-foreground/70" /> Stand {first}
              </p>
            </div>
            <RankingBars ranking={ranking} baseline={baseline} firstYear={first} highlightId={series.id} />
          </Reveal>
        </section>

        {/* ── Year table (accessible + crawlable data) ───────────────── */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <Reveal>
            <details className="group surface overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-4 font-semibold">
                Alle Werte {first}–{last} als Tabelle
                <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
              </summary>
              <div className="overflow-x-auto border-t border-border/70">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-6 py-2 font-medium">Jahr</th>
                      <th className="px-6 py-2 text-right font-medium">{name}</th>
                      <th className="px-6 py-2 text-right font-medium">Ø Berlin</th>
                      <th className="px-6 py-2 text-right font-medium">Inserate</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums">
                    {[...years].reverse().map((y) => (
                      <tr key={y} className="border-t border-border/50">
                        <td className="px-6 py-2">{y}</td>
                        <td className="px-6 py-2 text-right">{series.values[y] != null ? `${EUR2.format(series.values[y])} €` : "—"}</td>
                        <td className="px-6 py-2 text-right text-muted-foreground">{EUR2.format(cityMean[y])} €</td>
                        <td className="px-6 py-2 text-right text-muted-foreground">
                          {series.sampleSizes[y] != null ? NUM.format(series.sampleSizes[y]!) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Reveal>
        </section>

        {/* ── Source + neighbours ────────────────────────────────────── */}
        <section className="border-t border-border/70 bg-muted/30">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
            {rentSource && (
              <div>
                <p className="eyebrow">Quelle</p>
                <p className="mt-3 font-semibold">{rentSource.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {rentSource.publisher}
                  {rentSource.license ? ` · ${rentSource.license.split("—")[0].trim()}` : ""}
                </p>
                <p className="mt-3 text-sm text-pretty text-muted-foreground">
                  Angebotsmiete = Median der neu inserierten Wohnungen. Sie
                  liegt meist über der Bestandsmiete; rechtlich maßgeblich für
                  bestehende Verträge ist der Mietspiegel.
                </p>
                {rentSource.source_url && (
                  <a
                    href={rentSource.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
                  >
                    Originalquelle <ArrowUpRight className="size-3.5" />
                  </a>
                )}
              </div>
            )}
            <div>
              <p className="eyebrow">Weiter durch Berlin</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {[
                  { b: prev, label: "Vorheriger" },
                  { b: next, label: "Nächster" },
                ].map(({ b, label }) => (
                  <Link
                    key={b.slug}
                    href={`/bezirk/${b.slug}`}
                    className="surface group p-4 transition-colors hover:border-foreground/25"
                  >
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="mt-1 flex items-center justify-between gap-2 font-semibold">
                      <span className="truncate">{b.name}</span>
                      <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-1" />
                    </p>
                  </Link>
                ))}
              </div>
              <Link href="/bezirke" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
                Alle 12 Bezirke im Vergleich <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
