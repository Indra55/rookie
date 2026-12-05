import { flagCode } from "@/lib/flags";
import { rateLimited } from "@/lib/groq";
import { ApiFootballError, findTeam, hasApiFootball } from "@/lib/index/apifootball";
import { findEspnTeam } from "@/lib/index/espn";

export const dynamic = "force-dynamic";

/**
 * A team's crest, by name: { logo } with an image URL that allows cross-origin reads (the living pitch
 * draws it in WebGL), or { logo: null }. Uses ESPN first (zero-key), with API-Football as backup, cached forever.
 */
export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name")?.trim().slice(0, 60) ?? "";
  if (name.length < 3) return Response.json({ logo: null });
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (rateLimited(`crest:${ip}`, 30)) return Response.json({ logo: null }, { status: 429 });
  const national = flagCode(name) != null;

  let logo: string | null = null;
  try {
    const team = await findEspnTeam(name, national);
    logo = team?.logo ?? null;
  } catch (e) {
    console.error("crest espn:", (e as Error).message);
  }

  if (!logo && hasApiFootball()) {
    try {
      const team = await findTeam(name, national);
      logo = team?.logo ?? null;
    } catch (e) {
      if (!(e instanceof ApiFootballError)) console.error("crest:", (e as Error).message);
    }
  }

  return Response.json(
    { logo },
    { headers: { "Cache-Control": logo ? "public, max-age=604800" : "no-store" } },
  );
}
