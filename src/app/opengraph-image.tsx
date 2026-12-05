import { ImageResponse } from "next/og";

import { getBerlinBundle } from "@/lib/data/berlin";
import { OG_SIZE, OgCard } from "@/lib/og";
import { changePct } from "@/lib/timeline";

export const alt = "MietCheck Map — Berliner Mieten 2012–2025 und Fairness-Check";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 86400;

export default async function Image() {
  const { timeline, shapes } = await getBerlinBundle();
  const first = timeline.years[0];
  const last = timeline.years[timeline.years.length - 1];
  const change = changePct(timeline.cityMean[first], timeline.cityMean[last]) ?? 0;
  const values = Object.fromEntries(timeline.districts.map((d) => [d.id, d.values[last]]));

  return new ImageResponse(
    (
      <OgCard
        eyebrow={`Berlin · ${first}–${last}`}
        title="Ist deine Miete"
        accent="fair?"
        lines={[
          `Angebotsmieten +${Math.round(change)} % seit ${first}.`,
          "Check gegen Mietspiegel und Markt.",
        ]}
        footer="Nur offizielle Quellen · kein Scraping · mietcheck-map.vercel.app"
        shapes={shapes}
        values={values}
      />
    ),
    size,
  );
}
