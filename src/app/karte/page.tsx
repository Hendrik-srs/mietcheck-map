import { BerlinMap } from "@/components/map/berlin-map";
import { getDistrictsGeoJSON } from "@/lib/data/districts";

export const metadata = {
  title: "Interaktive Karte",
  description:
    "Mietkarte für Berlin: Angebotsmieten aller 12 Bezirke von 2012 bis 2025 mit Zeitregler, Ranking und Detailansicht — aus offiziellen Quellen.",
};

// The GeoJSON payload only changes when the monthly ingest runs, so serve
// it prerendered rather than querying PostGIS on every visit.
export const revalidate = 3600;

/**
 * Full-bleed map. It deliberately skips the shared SiteHeader: the map
 * floats its own controls (pointer-events overlay) so nothing steals
 * vertical space from the data.
 */
export default async function KartePage() {
  const districts = await getDistrictsGeoJSON("berlin");

  return (
    <main id="main" className="relative h-dvh w-full overflow-hidden bg-muted/40">
      <h1 className="sr-only">Interaktive Mietkarte Berlin</h1>
      <BerlinMap districts={districts} />
    </main>
  );
}
