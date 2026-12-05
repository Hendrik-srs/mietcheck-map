import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { DistrictMiniMap, Sparkline, TrendFacts } from "@/components/charts/mini-charts";
import { RentLinesChart } from "@/components/charts/rent-lines-chart";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getBerlinBundle } from "@/lib/data/berlin";
import { rentToColor } from "@/lib/rent-color";
import { bezirkSlugForName } from "@/lib/slugs";
import { changePct, rankDistricts } from "@/lib/timeline";

export const metadata = {
  title: "Bezirke im Vergleich",
  description:
    "Alle 12 Berliner Bezirke im Vergleich: Angebotsmieten 2012–2025, Ranking und Entwicklung — aus dem IBB Wohnungsmarktbericht.",
};

export const revalidate = 86400;

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default async function BezirkePage() {
  const { timeline, shapes } = await getBerlinBundle();
  const { years, cityMean } = timeline;
  const first = years[0];
  const last = years[years.length - 1];
  const ranking = rankDistricts(timeline, last);
  const byId = new Map(timeline.districts.map((d) => [d.id, d]));
  const latest = Object.fromEntries(timeline.districts.map((d) => [d.id, d.values[last]]));
  const spread = ranking.length ? ranking[0].value - ranking[ranking.length - 1].value : 0;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main id="main" className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:pt-16">
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 fill-mode-both">
            <p className="eyebrow">Berlin · {ranking.length} Bezirke</p>
            <h1 className="font-display mt-4 text-6xl text-balance sm:text-7xl">
              Bezirke im <em className="text-ember-gradient pr-1">Vergleich</em>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
              Zwischen dem teuersten und dem günstigsten Bezirk liegen{" "}
              <strong className="font-semibold whitespace-nowrap tabular-nums text-foreground">{EUR2.format(spread)} €</strong>{" "}
              pro Quadratmeter. Im Mittel kostet eine angebotene Wohnung{" "}
              <strong className="font-semibold whitespace-nowrap tabular-nums text-foreground">{EUR2.format(cityMean[last])} €</strong>{" "}
              — {first} waren es {EUR2.format(cityMean[first])} €.
            </p>
          </div>
          <div className="mx-auto w-full max-w-md animate-in fade-in zoom-in-95 duration-1000 fill-mode-both">
            <DistrictMiniMap shapes={shapes} values={latest} />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" stagger={0.05}>
            {ranking.map((d) => {
              const series = byId.get(d.id)!;
              const slug = bezirkSlugForName(d.name);
              const vsCity = changePct(cityMean[last], d.value);
              return (
                <StaggerItem key={d.id}>
                  <Link
                    href={slug ? `/bezirk/${slug}` : "/bezirke"}
                    className="surface group relative block overflow-hidden p-5 transition-all hover:-translate-y-0.5 hover:border-foreground/25"
                  >
                    <span
                      className="absolute inset-y-0 left-0 w-1"
                      style={{ background: rentToColor(d.value) }}
                      aria-hidden
                    />
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-muted-foreground">#{d.rank}</p>
                        <p className="mt-1 truncate font-semibold">{d.name}</p>
                      </div>
                      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </div>
                    <div className="mt-4 flex items-end justify-between gap-4">
                      <div>
                        <p className="font-mono text-2xl font-medium tabular-nums">
                          {EUR2.format(d.value)} <span className="text-sm text-muted-foreground">€/m²</span>
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          <span className="text-ember">+{Math.round(d.change ?? 0)} %</span> seit {first}
                          {vsCity != null && (
                            <>
                              {" · "}
                              {vsCity >= 0 ? "+" : "−"}
                              {Math.abs(vsCity).toLocaleString("de-DE", { maximumFractionDigits: 0 })} % ggü. Ø
                            </>
                          )}
                        </p>
                      </div>
                      <div className="w-24 shrink-0">
                        <Sparkline values={series.values} years={years} />
                      </div>
                    </div>
                  </Link>
                </StaggerItem>
              );
            })}
          </Stagger>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <Reveal className="surface p-4 sm:p-6">
            <div className="mb-2 px-1">
              <p className="font-semibold">Entwicklung {first}–{last}</p>
              <p className="text-xs text-muted-foreground">Fahre über eine Linie, um einen Bezirk hervorzuheben.</p>
            </div>
            <RentLinesChart
              timeline={timeline}
              annotations={[
                { year: 2015, label: "Mietpreisbremse" },
                { year: 2020, label: "Mietendeckel" },
              ]}
            />
            <div className="mt-4">
              <TrendFacts values={cityMean} years={years} dipNote={{ 2020: "Mietendeckel" }} />
            </div>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
