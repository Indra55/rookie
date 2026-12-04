import "server-only";
import { store } from "../store";
import { bestTeam, formatOf, pickFixture, searchTerms, type AfEvent, type AfFixture, type AfLineup, type AfStats, type AfTeam } from "./teams";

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
  return { fixture: pick.fixture, alternatives: pick.alternatives, swapped: pick.swapped, home: fh, away: fa, events, lineups, stats, format: formatOf(pick.fixture, all) };
}
