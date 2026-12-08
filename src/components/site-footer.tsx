import Link from "next/link";
import { Code2 } from "lucide-react";

import { Logo } from "@/components/logo";
import { REPO_URL } from "@/lib/site";
import { BERLIN_BEZIRKE } from "@/lib/slugs";

export function SiteFooter() {
  return (
    <footer className="mt-auto print:hidden border-t border-border/70 bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_2fr]">
        <div className="max-w-sm">
          <Link href="/" className="inline-flex items-center gap-2.5 font-semibold tracking-tight">
            <Logo className="size-7" />
            MietCheck<span className="-ml-1.5 font-normal text-muted-foreground">Map</span>
          </Link>
          <p className="mt-4 text-sm text-pretty text-muted-foreground">
            Mietpreise und Fairness-Check für Berlin und Regensburg — ausschließlich aus
            offiziellen, frei zugänglichen Quellen. Jeder Wert belegt,
            nichts gescrapt.
          </p>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3.5 py-1.5 text-sm font-medium transition-colors hover:border-foreground/30"
          >
            <Code2 className="size-4" />
            Open Source auf GitHub
          </a>
        </div>

        <div className="grid gap-10 sm:grid-cols-[auto_1fr]">
          <div>
            <p className="eyebrow mb-4">Produkt</p>
            <ul className="grid gap-2.5 text-sm">
              {[
                ["/karte", "Interaktive Karte"],
                ["/check", "Fairness-Check"],
                ["/bezirke", "Berlin: alle Bezirke"],
                ["/regensburg", "Regensburg"],
                ["/quellen", "Datenquellen"],
                ["/projekt", "Über das Projekt"],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="eyebrow mb-4">Berlin nach Bezirk</p>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-3">
              {BERLIN_BEZIRKE.map(({ slug, name }) => (
                <li key={slug} className="min-w-0">
                  <Link
                    href={`/bezirk/${slug}`}
                    className="block text-pretty text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            Daten: IBB Wohnungsmarktbericht · Mietspiegel Berlin und Regensburg 2026 ·
            Zensus 2022 · BBSR · Geoportal Berlin · Stadt Regensburg · Eurostat GISCO
          </p>
          <p>Kein Tracking · keine Werbung · MIT-Lizenz</p>
        </div>
      </div>
    </footer>
  );
}
