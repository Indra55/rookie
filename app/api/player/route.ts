import { loadMatch } from "@/lib/load";
import { seasonCard } from "@/lib/playerdb";

/** A player's card numbers as they stood on match day, from the open Transfermarkt dataset. No API calls. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const mx = await loadMatch(q.get("bundleId"));
  const p = mx?.player(Number(q.get("playerId")));
  if (!mx || !p) return Response.json({ card: null }, { status: 404 });
  const card = seasonCard(mx, p);
  return Response.json({ card }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
