import { ImageResponse } from "next/og";

import { getRegensburgBundle, REGENSBURG_ASKED, REGENSBURG_PAID } from "@/lib/data/regensburg";
import { OG_SIZE, OgCard } from "@/lib/og";
import { PAID_RENT_DOMAIN } from "@/lib/rent-color";

export const alt = "Mieten in Regensburg — 18 Stadtbezirke im Vergleich";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 86400;

const EUR2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function Image() {
  const { rents, shapes } = await getRegensburgBundle();
  return new ImageResponse(
    (
      <OgCard
        eyebrow={`Regensburg · ${rents.length} Stadtbezirke`}
        title="Was Regensburg"
        accent="wirklich zahlt."
        lines={[
          `${EUR2.format(REGENSBURG_PAID.value)} €/m² im Bestand (${REGENSBURG_PAID.year}).`,
          `${EUR2.format(REGENSBURG_ASKED.value)} €/m² in Inseraten (${REGENSBURG_ASKED.year}).`,
        ]}
        footer="Zensus 2022 · Mietspiegel 2026 · mietcheck-map.vercel.app"
        shapes={shapes}
        values={Object.fromEntries(rents.map((d) => [d.id, d.value]))}
        scale={PAID_RENT_DOMAIN}
      />
    ),
    size,
  );
}
