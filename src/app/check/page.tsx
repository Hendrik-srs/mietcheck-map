import Link from "next/link";
import { BookOpenCheck, Building2, MapPinned, Scale } from "lucide-react";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getRentTimeline } from "@/lib/data/timeline";
import { CheckExperience } from "./check-form";

export const metadata = {
  title: "Fairness-Check",
  description:
    "Prüfe deine Berliner Miete gegen den Mietspiegel 2024 und den Angebotsmieten-Median deines Bezirks — adressgenau, ohne Login, nur offizielle Quellen.",
};

// Only the market mean for the live preview comes from the database.
export const revalidate = 3600;

const STEPS = [
  {
    icon: MapPinned,
    title: "Adresse → Bezirk & Wohnlage",
    text: "PostGIS findet Bezirk und Ortsteil; die amtliche Wohnlage kommt aus über 400.000 klassifizierten Adressen.",
  },
  {
    icon: BookOpenCheck,
    title: "Mietspiegel 2024",
    text: "Wohnlage, Baujahr und Fläche bestimmen die Tabellenzeile — mit Spanne, Mittelwert und der +10-%-Linie der Mietpreisbremse.",
  },
  {
    icon: Building2,
    title: "Markt im Bezirk",
    text: "Der Angebotsmieten-Median aus dem IBB Wohnungsmarktbericht ordnet ein, was gerade verlangt wird.",
  },
];

export default async function CheckPage() {
  let marketMean: number | null = null;
  let marketYear: number | null = null;
  try {
    const timeline = await getRentTimeline("berlin");
    marketYear = timeline.years[timeline.years.length - 1] ?? null;
    marketMean = marketYear ? (timeline.cityMean[marketYear] ?? null) : null;
  } catch {
    // The live preview simply omits the comparison.
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main id="main" className="relative flex-1">
        <div
          className="pointer-events-none absolute -top-32 left-1/2 h-80 w-[60rem] max-w-full -translate-x-1/2 rounded-full bg-ember/10 blur-[110px]"
          aria-hidden
        />
        <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-24 sm:px-6 sm:pt-16">
          <div className="max-w-2xl animate-in fade-in slide-in-from-bottom-4 duration-700 fill-mode-both">
            <p className="eyebrow inline-flex items-center gap-2">
              <Scale className="size-3.5" /> Fairness-Check · Berlin
            </p>
            <h1 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
              Zahlst du, was <em className="text-ember-gradient pr-1">üblich</em> ist?
            </h1>
            <p className="mt-5 text-lg text-pretty text-muted-foreground">
              Adresse, Fläche und Kaltmiete — wir vergleichen mit dem amtlichen
              Mietspiegel und dem Markt in deinem Bezirk. Dauert 30 Sekunden.
            </p>
          </div>

          <div className="mt-12 grid items-start gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-14">
            <div className="animate-in fade-in slide-in-from-bottom-6 duration-700 fill-mode-both [animation-delay:120ms]">
              <CheckExperience marketMean={marketMean} marketYear={marketYear} />
            </div>

            <aside className="animate-in fade-in duration-1000 fill-mode-both [animation-delay:300ms] lg:sticky lg:top-24">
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
                Datenschutz: Die Adresse geht nur an den Geocoder und wird nicht
                gespeichert. Vorschläge laufen über unseren eigenen Proxy — deine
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
