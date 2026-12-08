import Link from "next/link";
import { BookOpenCheck, Building2, MapPinned, Scale } from "lucide-react";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { REGENSBURG_ASKED } from "@/lib/data/regensburg";
import { getRentTimeline } from "@/lib/data/timeline";
import { CheckExperience, type MarketPreview } from "./check-form";

export const metadata = {
  title: "Fairness-Check",
  description:
    "Prüfe deine Miete in Berlin oder Regensburg gegen den amtlichen Mietspiegel 2026 und den Markt — adressgenau, ohne Login, nur offizielle Quellen.",
};

// Only the market mean for the live preview comes from the database.
export const revalidate = 3600;

const STEPS = [
  {
    icon: MapPinned,
    title: "Adresse → Lage",
    text: "PostGIS findet Bezirk und Ortsteil. In Berlin kommt die amtliche Wohnlage aus über 400.000 klassifizierten Adressen dazu.",
  },
  {
    icon: BookOpenCheck,
    title: "Mietspiegel 2026",
    text: "Lage, Baujahr, Fläche und auf Wunsch die Ausstattung ergeben die ortsübliche Vergleichsmiete. Jeder Rechenschritt steht im Ergebnis.",
  },
  {
    icon: Building2,
    title: "Markt",
    text: "Amtliche Angebotsmieten ordnen ein, was gerade verlangt wird: in Berlin je Bezirk, in Regensburg stadtweit.",
  },
];

export default async function CheckPage() {
  const market: MarketPreview = { regensburg: REGENSBURG_ASKED };
  try {
    const { years, cityMean } = await getRentTimeline("berlin");
    const year = years[years.length - 1];
    if (cityMean[year]) market.berlin = { value: cityMean[year], year };
  } catch {
    // The live preview simply omits the comparison.
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main id="main" className="relative flex-1">
        <div
          className="glow print:hidden inset-x-0 -top-64 mx-auto h-[36rem] max-w-6xl [--glow:13%]"
          aria-hidden
        />
        <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-24 sm:px-6 sm:pt-16 print:p-0">
          <div className="max-w-2xl animate-rise print:hidden">
            <p className="eyebrow inline-flex items-center gap-2">
              <Scale className="size-3.5" /> Fairness-Check · Berlin und Regensburg
            </p>
            <h1 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
              Zahlst du, was <em className="text-ember-gradient pr-1">üblich</em> ist?
            </h1>
            <p className="mt-5 text-lg text-pretty text-muted-foreground">
              Adresse, Fläche und Kaltmiete — wir vergleichen mit dem amtlichen
              Mietspiegel und dem Markt. Dauert 30 Sekunden.
            </p>
          </div>

          <div className="mt-12 grid items-start gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-14 print:mt-0 print:block">
            <div className="animate-rise [--rise:2.5rem]">
              <CheckExperience market={market} />
            </div>

            <aside className="animate-rise [--rise:3.25rem] print:hidden lg:sticky lg:top-24">
              <p className="eyebrow">So rechnen wir</p>
              <ol className="mt-5 grid gap-6">
                {STEPS.map(({ icon: Icon, title, text }, i) => (
                  <li key={title} className="flex gap-4">
                    <span className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card">
                      <Icon className="size-4.5 text-ember" strokeWidth={1.8} />
                      <span className="absolute -top-1.5 -right-1.5 inline-flex size-4 items-center justify-center rounded-full bg-foreground font-mono text-[9px] text-background">
                        {i + 1}
                      </span>
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">{title}</span>
                      <span className="mt-1 block text-sm text-pretty text-muted-foreground">{text}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mt-8 rounded-2xl border border-border bg-muted/40 p-4 text-xs text-pretty text-muted-foreground">
                Datenschutz: Die Adresse geht nur an die Adresssuche und wird nicht
                gespeichert. Die Anfrage läuft über unseren eigenen Server — deine
                IP erreicht keinen Drittanbieter.{" "}
                <Link href="/quellen" className="font-medium text-foreground underline-offset-2 hover:underline">
                  Alle Quellen
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
