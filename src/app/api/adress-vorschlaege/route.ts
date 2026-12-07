import { NextResponse } from "next/server";

import { searchAddresses } from "@/lib/address-search";
import { isCityId } from "@/lib/cities";

export type { AddressSuggestion } from "@/lib/address-search";

/** Address suggestions for the Fairness-Check: `?q=<text>&stadt=<city>`. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().slice(0, 120) ?? "";
  const stadt = params.get("stadt");
  const city = isCityId(stadt) ? stadt : "berlin";

  // Below three characters every query matches half the city.
  if (query.length < 3) return NextResponse.json({ suggestions: [] });

  try {
    return NextResponse.json(
      { suggestions: await searchAddresses(query, city) },
      // Same prefix typed again within the minute is common; let the edge
      // absorb it without another upstream call.
      { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } },
    );
  } catch (error) {
    console.error("[adress-vorschlaege]", error);
    // A failing suggestion service must not block the form: the address can
    // still be typed by hand and is resolved on submit.
    return NextResponse.json({ suggestions: [] });
  }
}
