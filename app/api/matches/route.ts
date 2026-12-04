import { listIndexedMatches } from "@/lib/load";

export const dynamic = "force-dynamic";

export async function GET() {
  const matches = await listIndexedMatches();
  return Response.json({ matches }, { headers: { "Cache-Control": "no-store" } });
}
