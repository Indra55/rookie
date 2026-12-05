import { findCutout } from "@/lib/cutouts";
import { loadMatch } from "@/lib/load";
import { seasonCard } from "@/lib/playerdb";

/** { url } of a player's cutout for the player card, or { url: null } to fall back to the small headshot. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const mx = await loadMatch(q.get("bundleId"));
  const p = mx?.player(Number(q.get("playerId")));
  if (!mx || !p) return Response.json({ url: null }, { status: 404 });
  // the bundle often has "K. Mbappé"; the open dataset has the full name the search needs
  const name = seasonCard(mx, p)?.name ?? p.name;
  try {
    const url = await findCutout(name, mx.teamName(p.team));
    return Response.json({ url }, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch (e) {
    console.warn("cutout:", (e as Error).message);
    return Response.json({ url: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
