import { CITY_IDS, isCityId } from "@/lib/cities";
import { getCityMap } from "@/lib/data/city-map";

// Generated at build time and refreshed hourly, like the pages. The data
// itself only changes with the monthly ingest.
export const dynamic = "force-static";
export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return CITY_IDS.map((stadt) => ({ stadt }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ stadt: string }> }) {
  const { stadt } = await params;
  if (!isCityId(stadt)) return new Response(null, { status: 404 });
  return Response.json(await getCityMap(stadt));
}
