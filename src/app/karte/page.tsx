import type { Metadata } from "next";
import { preload } from "react-dom";

import { MapPoster } from "@/components/map/map-poster";
import { RentMap } from "@/components/map/rent-map";
import { getRentTimeline } from "@/lib/data/timeline";

export const metadata: Metadata = {
  title: "Interaktive Karte",
  description:
    "Mietkarte für Berlin und Regensburg: Angebotsmieten der 12 Berliner Bezirke von 2012 bis 2025 mit Zeitregler, gezahlte Mieten in 18 Regensburger Stadtbezirken — aus offiziellen Quellen.",
};

export const revalidate = 3600;

/**
 * Full-bleed map. It deliberately skips the shared SiteHeader: the map
 * floats its own controls (pointer-events overlay) so nothing steals
 * vertical space from the data.
 */
export default async function KartePage() {
  preload("/api/karte/berlin", { as: "fetch", crossOrigin: "anonymous" });
  const { years, cityMean } = await getRentTimeline("berlin");

  return (
    <main id="main" className="relative h-dvh w-full overflow-hidden bg-muted/40">
      <h1 className="sr-only">Mietkarte für Berlin und Regensburg</h1>
      <RentMap poster={<MapPoster berlinMean={cityMean[years[years.length - 1]] ?? null} />} />
    </main>
  );
}
