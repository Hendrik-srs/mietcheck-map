"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw } from "lucide-react";

import { Logo } from "@/components/logo";

/** Shown when a page fails while rendering, instead of a blank screen. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="flex min-h-screen items-center justify-center px-4 py-16">
      <div className="max-w-lg text-center">
        <Logo className="mx-auto size-12" />
        <h1 className="font-display mt-8 text-5xl text-balance sm:text-6xl">
          Da ist etwas schiefgelaufen.
        </h1>
        <p className="mt-5 text-pretty text-muted-foreground">
          Der Fehler liegt bei uns, nicht bei dir. Oft hilft ein zweiter Versuch.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background"
          >
            <RotateCcw className="size-4" aria-hidden />
            Noch einmal versuchen
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center rounded-full border border-border bg-card px-5 text-sm font-medium"
          >
            Startseite
          </Link>
        </div>
      </div>
    </main>
  );
}
