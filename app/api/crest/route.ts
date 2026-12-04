import { flagCode } from "@/lib/flags";
import { rateLimited } from "@/lib/groq";
import { ApiFootballError, findTeam, hasApiFootball } from "@/lib/index/apifootball";

export const dynamic = "force-dynamic";

/**
 * A team's crest, by name: { logo } with an image URL that allows cross-origin reads (the living pitch
 * draws it in WebGL), or { logo: null }. Lookups go through API-Football's team search, cached forever.
 */
export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name")?.trim().slice(0, 60) ?? "";
  if (name.length < 3 || !hasApiFootball()) return Response.json({ logo: null });
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (rateLimited(`crest:${ip}`, 30)) return Response.json({ logo: null }, { status: 429 });
  try {
    const team = await findTeam(name, flagCode(name) != null);
    return Response.json({ logo: team?.logo ?? null }, { headers: { "Cache-Control": "public, max-age=604800" } });
  } catch (e) {
    // out of quota or offline: no crest this time, and don't let anything cache the miss
    if (!(e instanceof ApiFootballError)) console.error("crest:", (e as Error).message);
    return Response.json({ logo: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
