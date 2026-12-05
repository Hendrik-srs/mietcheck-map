import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="relative flex flex-1 items-center overflow-hidden">
        <div className="bg-dot-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_50%_50%_at_50%_50%,black,transparent)]" aria-hidden />
        <div className="relative mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
          <p className="font-mono text-sm text-ember">404</p>
          <h1 className="font-display mt-4 text-6xl text-balance sm:text-7xl">
            Diese Adresse liegt außerhalb der Karte.
          </h1>
          <p className="mt-5 text-pretty text-muted-foreground">
            Die Seite gibt es nicht (mehr). Vielleicht suchst du einen dieser Wege:
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/check"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background"
            >
              Miete prüfen <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/karte"
              className="inline-flex h-11 items-center rounded-full border border-border bg-card px-5 text-sm font-medium"
            >
              Zur Karte
            </Link>
            <Link
              href="/"
              className="inline-flex h-11 items-center rounded-full px-4 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Startseite
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
