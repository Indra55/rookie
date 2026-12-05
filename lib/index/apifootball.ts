import "server-only";
import { flagCode } from "../flags";
import { store } from "../store";
import type { Player } from "../types";
import { bestTeam, formatOf, personScore, pickFixture, searchTerms, type AfEvent, type AfFixture, type AfLineup, type AfStats, type AfTeam } from "./teams";

/**
 * API-Football v3, the ground truth for what happened. Free plan: 100 requests a day and a limited range of
 * seasons, so every response is cached forever and a match costs about six requests the first time.
 */
const BASE = "https://v3.football.api-sports.io";
export const hasApiFootball = () => Boolean(process.env.API_FOOTBALL_KEY);

export class ApiFootballError extends Error {
  constructor(readonly kind: "plan" | "quota" | "auth" | "network" | "not_found", message: string) { super(message); }
}

async function get<T>(path: string, params: Record<string, string | number>): Promise<T[]> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const key = `af:${path}?${qs}`;
  const hit = await store.get<T[]>(key);
  if (hit) return hit;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}?${qs}`, { headers: { "x-apisports-key": process.env.API_FOOTBALL_KEY! }, signal: AbortSignal.timeout(15_000) });
  } catch (e) { throw new ApiFootballError("network", `API-Football unreachable: ${(e as Error).message}`); }
  if (res.status === 401 || res.status === 403) throw new ApiFootballError("auth", "API-Football rejected the key");
  if (res.status === 429) throw new ApiFootballError("quota", "API-Football rate limit");
  if (!res.ok) throw new ApiFootballError("network", `API-Football ${res.status}`);
  const body = (await res.json()) as { response?: T[]; errors?: Record<string, string> | string[] };
  const errs = body.errors && !Array.isArray(body.errors) ? body.errors : {};
  if (errs.plan) throw new ApiFootballError("plan", errs.plan);
  if (errs.requests || errs.rateLimit) throw new ApiFootballError("quota", errs.requests ?? errs.rateLimit);
  if (errs.token) throw new ApiFootballError("auth", errs.token);
  if (Object.keys(errs).length) throw new ApiFootballError("network", JSON.stringify(errs).slice(0, 200));
  const out = body.response ?? [];
  // empty answers are cached too: a search that found nothing won't find it tomorrow either
  await store.set(key, out);
  return out;
}

export async function findTeam(name: string, national?: boolean): Promise<AfTeam | null> {
  for (const term of searchTerms(name)) {
    const found = (await get<{ team: AfTeam }>("/teams", { search: term })).map((x) => x.team);
    const t = bestTeam(name, found, national);
    if (t) return t;
  }
  return null;
}

export interface FoundMatch {
  fixture: AfFixture; alternatives: AfFixture[]; swapped: boolean;
  home: AfTeam; away: AfTeam;
  events: AfEvent[]; lineups: AfLineup[]; stats: AfStats[];
  format: ReturnType<typeof formatOf>;
  provider?: "apifootball" | "espn";
}

/** Highlight teams and score -> the fixture and everything about it. Null when it can't be pinned down. */
export async function findMatch(home: string, away: string, score: [number, number] | null, competition?: string): Promise<FoundMatch | null> {
  const [h, a] = [await findTeam(home), await findTeam(away)];
  if (!h || !a || h.id === a.id) return null;
  const all = await get<AfFixture>("/fixtures/headtohead", { h2h: `${h.id}-${a.id}` });
  const pick = pickFixture(all, h.id, score, competition);
  if (!pick.fixture) return null;
  const id = pick.fixture.fixture.id;
  const [events, lineups, stats] = [
    await get<AfEvent>("/fixtures/events", { fixture: id }),
    await get<AfLineup>("/fixtures/lineups", { fixture: id }),
    await get<AfStats>("/fixtures/statistics", { fixture: id }).catch(() => [] as AfStats[]),
  ];
  // the fixture decides home and away; the highlight's orientation is fixed up by the caller
  const [fh, fa] = pick.fixture.teams.home.id === h.id ? [h, a] : [a, h];
  return { fixture: pick.fixture, alternatives: pick.alternatives, swapped: pick.swapped, home: fh, away: fa, events, lineups, stats, format: formatOf(pick.fixture, all), provider: "apifootball" };
}

export interface AfSquadPlayer { id: number; name: string; number: number | null; position?: string | null }

/** Cached squad roster for one API-Football team (1 request, cached forever). */
export async function findSquad(teamId: number): Promise<AfSquadPlayer[]> {
  const rows = await get<{ team: { id: number }; players: AfSquadPlayer[] }>("/players/squads", { team: teamId });
  return rows[0]?.players ?? [];
}

/**
 * Best-effort player headshot ID enrichment for ESPN-sourced matches.
 * Uses cached team + squad lookups from API-Football so Player Cards keep real face cutouts;
 * silently skips on quota/network/auth errors so indexing never fails.
 */
export async function attachApiFootballPhotos(players: Player[], homeName: string, awayName: string): Promise<void> {
  if (!hasApiFootball() || !players.length) return;
  const enrichSide = async (side: "home" | "away", teamName: string) => {
    const sidePlayers = players.filter((p) => p.team === side && p.af == null);
    if (!sidePlayers.length) return;
    try {
      const team = await findTeam(teamName, flagCode(teamName) != null);
      if (!team) return;
      const squad = await findSquad(team.id);
      if (!squad.length) return;
      for (const p of sidePlayers) {
        let best: AfSquadPlayer | null = null;
        let bestScore = 0;
        for (const sq of squad) {
          let s = personScore(p.name, sq.name);
          if (p.number > 0 && sq.number != null && p.number === sq.number) s += 0.12;
          if (s > bestScore) {
            best = sq;
            bestScore = s;
          }
        }
        if (best && bestScore >= 0.72) p.af = best.id;
      }
    } catch (e) {
      console.warn(`api-football photos (${teamName}):`, (e as Error).message);
    }
  };
  await Promise.all([enrichSide("home", homeName), enrichSide("away", awayName)]);
}
