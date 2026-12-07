import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, Scale } from "lucide-react";

import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { MietspiegelLab } from "@/components/regensburg/mietspiegel-lab";
import { RentGrid } from "@/components/regensburg/rent-grid";
import { RentLevels } from "@/components/regensburg/rent-levels";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  getRegensburgBundle,
  REGENSBURG_ASKED,
  REGENSBURG_CUSTOMARY,
  REGENSBURG_GRID,
  REGENSBURG_PAID,
} from "@/lib/data/regensburg";
import { REGENSBURG_LAGE } from "@/lib/mietspiegel/regensburg";
import { signedPct } from "@/lib/mietspiegel/types";
import { PAID_RENT_DOMAIN, rentToColor } from "@/lib/rent-color";

export const metadata: Metadata = {
  title: "Mieten in Regensburg",
  description:
    "Was Regensburg wirklich zahlt: Mieten im 100-Meter-Raster aus dem Zensus 2022, Mietspiegel 2026 zum Ausprobieren und alle 18 Stadtbezirke im Vergleich.",
  alternates: { canonical: "/regensburg" },
};

export const revalidate = 86400;

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const NUM = new Intl.NumberFormat("de-DE");
const EXAMPLE_SQM = 60;

export default async function RegensburgPage() {
  const { rents, shapes } = await getRegensburgBundle();
  const top = rents[0];
  const bottom = rents[rents.length - 1];
  const gap = REGENSBURG_ASKED.value - REGENSBURG_PAID.value;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main id="main" className="flex-1">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute -top-40 right-[-10%] size-[640px] rounded-full bg-ember/15 blur-[130px]"
            aria-hidden
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-12 pb-20 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-14">
            <div className="animate-rise">
              <p className="eyebrow">Regensburg · {rents.length} Stadtbezirke</p>
              <h1 className="font-display mt-4 text-6xl text-balance sm:text-7xl">
                Was Regensburg <em className="text-ember-gradient pr-1">wirklich</em> zahlt.
              </h1>
              <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
                Im Schnitt{" "}
                <strong className="font-semibold whitespace-nowrap text-foreground tabular-nums">
                  {EUR2.format(REGENSBURG_PAID.value)} €
                </strong>{" "}
                kalt pro Quadratmeter. Das ergab der Zensus {REGENSBURG_PAID.year} für{" "}
                {NUM.format(REGENSBURG_PAID.flats)} vermietete Wohnungen. Jedes Quadrat auf
                der Karte steht für 100 mal 100 Meter Stadt.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link
                  href="/check?stadt=regensburg"
                  className="group inline-flex h-12 items-center gap-2.5 rounded-full bg-foreground px-7 text-[15px] font-medium text-background shadow-[0_10px_30px_-10px] shadow-foreground/40 transition-all hover:gap-3.5"
                >
                  <Scale className="size-4" />
                  Miete prüfen
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/karte?stadt=regensburg"
                  className="group inline-flex items-center gap-1.5 text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Auf der Karte
                  <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>
            </div>
            <div className="surface p-5 sm:p-7">
              <RentGrid shapes={shapes} interactive />
            </div>
          </div>
        </section>

        {/* ── Three levels ─────────────────────────────────────────────── */}
        <section className="border-y border-border/70 bg-muted/40">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-24 sm:px-6 sm:py-28 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
            <Reveal>
              <p className="eyebrow">Drei Niveaus</p>
              <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
                Gezahlt, üblich, verlangt.
              </h2>
              <p className="mt-6 text-lg text-pretty text-muted-foreground">
                Drei amtliche Zahlen für dieselbe Stadt. Zwischen laufenden Verträgen und
                neuen Inseraten liegen{" "}
                <strong className="font-semibold whitespace-nowrap text-foreground tabular-nums">
                  {EUR2.format(gap)} €
                </strong>{" "}
                pro Quadratmeter. Bei {EXAMPLE_SQM} m² macht das{" "}
                <strong className="font-semibold whitespace-nowrap text-foreground tabular-nums">
                  {NUM.format(Math.round(gap * EXAMPLE_SQM))} €
                </strong>{" "}
                im Monat.
              </p>
              <p className="mt-4 text-sm text-pretty text-muted-foreground">
                Die Zahlen stammen aus verschiedenen Jahren. Ein Teil des Abstands ist also
                auch der allgemeine Anstieg seit {REGENSBURG_PAID.year}.
              </p>
            </Reveal>
            <Reveal delay={0.1} className="surface p-6 sm:p-8">
              <RentLevels
                levels={[
                  {
                    label: "Gezahlt",
                    ...REGENSBURG_PAID,
                    covers: "Alle laufenden Mietverträge, auch jahrzehntealte.",
                    source: "Zensus 2022",
                    color: rentToColor(8),
                  },
                  {
                    label: "Ortsüblich",
                    ...REGENSBURG_CUSTOMARY,
                    covers: "In den letzten sechs Jahren vereinbart oder erhöht.",
                    source: "Mietspiegel 2026",
                    color: rentToColor(12),
                  },
                  {
                    label: "Verlangt",
                    ...REGENSBURG_ASKED,
                    covers: "Inserierte Wohnungen bei Wiedervermietung.",
                    source: "BBSR, Deutschlandatlas",
                    color: rentToColor(15.5),
                  },
                ]}
              />
            </Reveal>
          </div>
        </section>

        {/* ── Try the Mietspiegel ──────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-28">
          <Reveal className="max-w-2xl">
            <p className="eyebrow">Mietspiegel 2026</p>
            <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
              Schieb dir deine Wohnung zusammen.
            </h2>
            <p className="mt-6 text-lg text-pretty text-muted-foreground">
              Der Mietspiegel beginnt mit einer Basismiete nach Wohnfläche. Baujahr, Lage
              und Ausstattung kommen in Prozent dazu oder gehen ab.
            </p>
          </Reveal>
          <Reveal delay={0.1} className="mt-12">
            <MietspiegelLab />
          </Reveal>
        </section>

        {/* ── Districts ────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6 sm:pb-28">
          <Reveal className="max-w-2xl">
            <p className="eyebrow">Stadtbezirke</p>
            <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
              {top.name} oben, {bottom.name.split("–")[0]} unten.
            </h2>
            <p className="mt-6 text-lg text-pretty text-muted-foreground">
              Gezahlte Miete {REGENSBURG_PAID.year} je Stadtbezirk, daneben der Zu- oder
              Abschlag, den der Mietspiegel für die Lage ansetzt.
            </p>
          </Reveal>
          <Stagger as="ol" className="mt-12 grid gap-x-12 gap-y-1 lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-9" stagger={0.03}>
            {rents.map((d) => (
              <StaggerItem
                as="li"
                key={d.id}
                className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto_3.25rem] items-center gap-x-3 gap-y-1.5 border-b border-border/70 py-3 text-sm"
              >
                <span className="font-mono text-xs text-muted-foreground tabular-nums">{d.rank}</span>
                <span className="truncate font-medium" title={d.name}>
                  {d.name}
                </span>
                <span className="font-mono tabular-nums">{EUR2.format(d.value)} €</span>
                <span className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                  {signedPct(REGENSBURG_LAGE[d.name]?.pct ?? 0)}
                </span>
                <span className="col-span-3 col-start-2 h-1.5 rounded-full bg-foreground/[0.06]" aria-hidden>
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${(d.value / top.value) * 100}%`,
                      background: rentToColor(d.value, PAID_RENT_DOMAIN),
                    }}
                  />
                </span>
              </StaggerItem>
            ))}
          </Stagger>
          <p className="mt-6 max-w-3xl text-xs text-pretty text-muted-foreground">
            Eigene Berechnung aus {NUM.format(REGENSBURG_GRID.cells.length)} Gitterzellen,
            gewichtet mit der Zahl der Wohnungen. Quellen: Statistische Ämter des Bundes und
            der Länder, Zensus 2022 (dl-de/by-2-0); Stadtbezirke: Stadt Regensburg (CC BY
            4.0); Mietspiegel: Stadt Regensburg, Amt für Stadtentwicklung.{" "}
            <Link href="/quellen" className="underline underline-offset-2 hover:text-foreground">
              Alle Quellen
            </Link>
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
