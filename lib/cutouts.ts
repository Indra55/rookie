import "server-only";
import { store } from "./store";

/**
 * A player's waist-up cutout (transparent PNG, 500 to 700 px) from TheSportsDB, found by full name and team.
 * API-Football's photos are 150 px heads on white, too small for the player card. Cached: hits forever, misses a week.
 * The free shared key "123" allows about 30 lookups a minute; THESPORTSDB_KEY swaps in a paid one.
 */
const KEY = process.env.THESPORTSDB_KEY ?? "123";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/** "FC Barcelona" and "Barcelona", "Manchester United" and "Man United": share a word that isn't filler. */
const FILLER = new Set(["fc", "cf", "afc", "sc", "ac", "cd", "club", "de", "the", "united", "city", "real"]);
const sameTeam = (a: string, b: string) => {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const wa = new Set(x.split(" ").filter((w) => !FILLER.has(w) && w.length > 2));
  return y.split(" ").some((w) => wa.has(w));
};

interface Hit { strPlayer?: string; strTeam?: string; strNationality?: string; strSport?: string; strCutout?: string | null }

export async function findCutout(name: string, team: string): Promise<string | null> {
  const key = `cutout:v1:${norm(name)}|${norm(team)}`;
  const cached = await store.get<{ url: string | null }>(key);
  if (cached) return cached.url;
  const q = encodeURIComponent(norm(name).replace(/ /g, "_"));
  const r = await fetch(`https://www.thesportsdb.com/api/v1/json/${KEY}/searchplayers.php?p=${q}`, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`thesportsdb ${r.status}`); // rate limited or down: try again next time, don't cache
  const all = (((await r.json()) as { player?: Hit[] | null }).player ?? []).filter((h) => h.strSport === "Soccer" && h.strCutout);
  // his club, else his country (a World Cup bundle's teams are countries), else the only footballer by that name
  const hit = all.find((h) => sameTeam(h.strTeam ?? "", team)) ?? all.find((h) => sameTeam(h.strNationality ?? "", team)) ?? (all.length === 1 ? all[0] : undefined);
  const url = hit?.strCutout ?? null;
  await store.set(key, { url }, url ? undefined : { ttlSec: 7 * 86400 });
  return url;
}
