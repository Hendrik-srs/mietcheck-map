"use client";

import dynamic from "next/dynamic";

import { Logo } from "@/components/logo";
import type { DistrictsFeatureCollection } from "@/lib/data/districts";

// MapLibre touches `window` at import time — defer to client-only render.
const MapInner = dynamic(() => import("./berlin-map-inner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-muted/40">
      <Logo className="size-10 animate-pulse" />
      <p className="text-sm text-muted-foreground">Karte wird geladen …</p>
    </div>
  ),
});

export function BerlinMap({ districts }: { districts: DistrictsFeatureCollection }) {
  return <MapInner districts={districts} />;
}
