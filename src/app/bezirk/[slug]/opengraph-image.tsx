import { ImageResponse } from "next/og";

import { getBerlinBundle } from "@/lib/data/berlin";
import { OG_SIZE, OgCard } from "@/lib/og";
import { BERLIN_BEZIRKE, bezirkNameForSlug } from "@/lib/slugs";
import { changePct, rankDistricts } from "@/lib/timeline";

export const alt = "Mieten im Berliner Bezirk — MietCheck Map";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 86400;

export async function generateStaticParams() {
  return BERLIN_BEZIRKE.map(({ slug }) => ({ slug }));
}

const EUR2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const name = bezirkNameForSlug(slug) ?? "Berlin";
  const { timeline, shapes } = await getBerlinBundle();
  const first = timeline.years[0];
  const last = timeline.years[timeline.years.length - 1];
  const series = timeline.districts.find((d) => d.name === name);
  const value = series?.values[last];
  const rank = series ? rankDistricts(timeline, last).find((r) => r.id === series.id)?.rank : undefined;
  const change = series ? changePct(series.values[first], value) : null;
  const values = Object.fromEntries(timeline.districts.map((d) => [d.id, d.values[last]]));

  const lines = [
    value != null ? `${EUR2.format(value)} €/m² Angebotsmiete ${last}` : "Mietpreise aus offiziellen Quellen",
    [rank ? `Platz ${rank} von 12` : null, change != null ? `+${Math.round(change)} % seit ${first}` : null]
      .filter(Boolean)
      .join(" · "),
  ].filter(Boolean);

  return new ImageResponse(
    (
      <OgCard
        eyebrow="Mieten in Berlin"
        title={name}
        lines={lines}
        footer="IBB Wohnungsmarktbericht · Mietspiegel 2026 · Geoportal Berlin"
        shapes={shapes}
        values={values}
        highlightId={series?.id}
      />
    ),
    size,
  );
}
