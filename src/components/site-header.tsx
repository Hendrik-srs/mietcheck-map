import Link from "next/link";

import { Logo } from "@/components/logo";
import { SiteNav } from "@/components/site-nav";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Shared header for every page except /karte, which floats its own
 * controls over the map (see karte/page.tsx).
 */
export function SiteHeader() {
  return (
    <header className="glass sticky print:hidden top-0 z-40 border-b border-border/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-1 px-3 min-[360px]:gap-2 min-[360px]:px-4 sm:px-6">
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2.5 rounded-lg font-semibold tracking-tight"
          aria-label="MietCheck Map – Startseite"
        >
          <Logo className="size-7 transition-transform duration-500 ease-out group-hover:rotate-[-8deg] group-hover:scale-105" />
          {/* On phones the links need the room; the mark alone is enough. */}
          <span className="hidden min-[500px]:inline">
            MietCheck<span className="font-normal text-muted-foreground"> Map</span>
          </span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <SiteNav />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
