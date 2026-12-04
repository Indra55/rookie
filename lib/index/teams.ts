import type { MatchFormat } from "../bundle";

/** API-Football shapes, only the fields Rookie reads. */
export interface AfTeam { id: number; name: string; code?: string | null; national?: boolean; country?: string; logo?: string }
export interface AfFixture {
  fixture: { id: number; date: string; status: { short: string }; referee?: string | null; venue?: { name?: string | null; city?: string | null } };
  league: { id: number; name: string; country?: string; season: number; round: string };
  teams: { home: { id: number; name: string }; away: { id: number; name: string } };
  goals: { home: number | null; away: number | null };
  score: { extratime?: { home: number | null; away: number | null }; penalty?: { home: number | null; away: number | null } };
}
export interface AfEvent {
  time: { elapsed: number; extra: number | null };
  team: { id: number; name: string };
  player: { id: number | null; name: string | null };
  assist: { id: number | null; name: string | null };
  type: string; detail: string; comments: string | null;
}
export interface AfLineup {
  team: { id: number; name: string; colors?: { player?: { primary?: string; number?: string } } | null };
  formation: string | null;
  startXI: { player: { id: number; name: string; number: number | null; pos: string | null; grid: string | null } }[];
  substitutes: { player: { id: number; name: string; number: number | null; pos: string | null; grid: string | null } }[];
}
export interface AfStats { team: { id: number }; statistics: { type: string; value: number | string | null }[] }

const STOP = new Set(["fc", "cf", "afc", "sc", "ac", "cd", "ud", "the", "club", "calcio", "ssc", "as", "rc", "sv", "fk", "bk", "if", "sk", "fbc", "cp", "sl", "de", "football", "futbol", "1"]);
/** Common short names on scoreboards and in titles -> the name a data provider uses. */
const ALIAS: Record<string, string> = {
  "man utd": "manchester united", "man united": "manchester united", "man u": "manchester united", "mufc": "manchester united",
  "man city": "manchester city", "mcfc": "manchester city", spurs: "tottenham", "tottenham hotspur": "tottenham",
  psg: "paris saint germain", "paris sg": "paris saint germain",
  barca: "barcelona", "bayern": "bayern munich", "bayern munchen": "bayern munich", "fc bayern": "bayern munich",
  wolves: "wolverhampton", "wolverhampton wanderers": "wolverhampton", "nottm forest": "nottingham forest", "notts forest": "nottingham forest",
  "newcastle utd": "newcastle", "newcastle united": "newcastle", "west ham united": "west ham", "brighton hove albion": "brighton",
  "leverkusen": "bayer leverkusen", gladbach: "borussia monchengladbach", bvb: "borussia dortmund", dortmund: "borussia dortmund",
  inter: "inter", "inter milan": "inter", internazionale: "inter", "ac milan": "ac milan", milan: "ac milan", juve: "juventus",
  atleti: "atletico madrid", "atletico de madrid": "atletico madrid", "real": "real madrid", "sporting cp": "sporting cp",
  usa: "usa", "united states": "usa", "usmnt": "usa", "korea republic": "south korea", "ir iran": "iran", "cote d ivoire": "ivory coast",
  turkiye: "turkey", holland: "netherlands", "czechia": "czech republic",
};

export function normName(raw: string): string {
  const base = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  if (ALIAS[base]) return ALIAS[base];
  const toks = base.split(" ").map((t) => (t === "utd" ? "united" : t)).filter((t) => !STOP.has(t));
  const joined = toks.join(" ");
  return ALIAS[joined] ?? joined;
}

/** 0..1: how likely two team names mean the same team. */
export function nameScore(a: string, b: string): number {
  const x = normName(a), y = normName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) return 0.85;
  const A = x.split(" "), B = y.split(" ");
  const hit = A.filter((t) => B.some((u) => u === t || (t.length >= 4 && u.startsWith(t)) || (u.length >= 4 && t.startsWith(u)))).length;
  return hit / Math.max(A.length, B.length);
}

/** The words to search API-Football with: the whole name, then its longest word. Only letters, numbers and spaces, 3+ chars. */
export function searchTerms(name: string): string[] {
  const n = normName(name);
  const longest = [...n.split(" ")].sort((a, b) => b.length - a.length)[0] ?? "";
  return [...new Set([n, longest])].filter((t) => t.length >= 3);
}

export function bestTeam(name: string, teams: AfTeam[], national?: boolean): AfTeam | null {
  let best: AfTeam | null = null, score = 0;
  for (const t of teams) {
    let s = nameScore(name, t.name);
    if (national != null && Boolean(t.national) !== national) s -= 0.2;
    // on a tie the shorter name is the main side: "Barcelona" over "Barcelona SC"
    if (s > score || (s === score && best && t.name.length < best.name.length)) { best = t; score = s; }
  }
  return score >= 0.5 ? best : null;
}

const FINISHED = new Set(["FT", "AET", "PEN"]);

/**
 * The fixture the highlight shows, among the two teams' head-to-head list. Score must match the scoreboard
 * (in the highlight's home/away orientation), the competition too when known. Most recent first.
 * When the scoreboard gave no final score, the goals Gemini counted stand in for it.
 */
export function pickFixture(fixtures: AfFixture[], homeId: number, score: [number, number] | null, competition?: string): { fixture: AfFixture | null; alternatives: AfFixture[]; swapped: boolean } {
  const done = fixtures.filter((f) => FINISHED.has(f.fixture.status.short)).sort((a, b) => b.fixture.date.localeCompare(a.fixture.date));
  const oriented = (f: AfFixture): [number, number] => (f.teams.home.id === homeId ? [f.goals.home ?? -1, f.goals.away ?? -1] : [f.goals.away ?? -1, f.goals.home ?? -1]);
  let pool = score ? done.filter((f) => { const [h, a] = oriented(f); return h === score[0] && a === score[1]; }) : done;
  if (competition && pool.length > 1) {
    // "league" and "cup" alone say nothing: Premier League and Champions League share a word
    const words = (s: string) => normName(s).split(" ").filter((w) => !["league", "cup", "uefa", "fifa", "liga"].includes(w));
    const same = pool.filter((f) => { const a = words(competition), b = words(f.league.name); return a.some((w) => b.includes(w)); });
    if (same.length) pool = same;
  }
  const fixture = pool[0] ?? null;
  return { fixture, alternatives: pool.slice(1, 4), swapped: fixture ? fixture.teams.home.id !== homeId : false };
}

/** League phase, knockout, two legs, or unknown, from the round name and what happened. */
export function formatOf(f: AfFixture, all: AfFixture[] = []): { format: MatchFormat; isFinal: boolean; leg?: 1 | 2; aggregate?: { home: number; away: number } } {
  const round = f.league.round ?? "";
  const isFinal = /^final$/i.test(round.trim()) || /\bfinal\b/i.test(round) && !/semi|quarter|1\/|round of|8th/i.test(round);
  const wentLong = f.fixture.status.short === "AET" || f.fixture.status.short === "PEN" || f.score.penalty?.home != null;
  const knockoutRound = /final|semi|quarter|round of|8th finals|1\/(8|4|2|16)|play-?offs?|knockout|preliminary|qualifying round|last 16|last 32/i.test(round);
  const leagueRound = /regular season|group|matchday|league stage|league phase|^league/i.test(round);
  // the other leg: same competition, season and round, the two teams the other way round
  const other = all.find((x) => x.fixture.id !== f.fixture.id && x.league.id === f.league.id && x.league.season === f.league.season && x.league.round === round
    && x.teams.home.id === f.teams.away.id && x.teams.away.id === f.teams.home.id);
  if ((knockoutRound || wentLong) && !isFinal && other) {
    const leg: 1 | 2 = other.fixture.date < f.fixture.date ? 2 : 1;
    // first leg goals, oriented to this match's home and away
    const aggregate = leg === 2 && other.goals.home != null && other.goals.away != null ? { home: other.goals.away, away: other.goals.home } : undefined;
    return { format: "knockout_two_legs", isFinal, leg, aggregate };
  }
  if (knockoutRound || wentLong) return { format: "knockout", isFinal };
  if (leagueRound) return { format: "league", isFinal: false };
  return { format: "unknown", isFinal: false };
}

/** "Mohamed Salah" -> "Salah", "M. Salah" -> "Salah", "Vinícius Júnior" -> "Vinícius". */
export function shortName(name: string): string {
  const n = name.trim();
  const dot = /^(?:[A-Z]\.\s*)+(.+)$/.exec(n);
  if (dot) return dot[1];
  const parts = n.split(/\s+/);
  while (parts.length > 1 && /^(jr\.?|junior|júnior|filho|neto|ii|iii)$/i.test(parts.at(-1)!)) parts.pop();
  return parts.at(-1) ?? n;
}

/** Same person? Gemini says "Salah", API-Football "M. Salah" or "Mohamed Salah". */
export function personScore(a: string, b: string): number {
  const x = normName(a).split(" "), y = normName(b).split(" ");
  const lx = normName(shortName(a)), ly = normName(shortName(b));
  if (normName(a) === normName(b)) return 1;
  if (lx === ly && lx.length >= 3) return 0.9;
  // spelling with or without a hyphen or space: "Al-Dawsari", "Al Dawsari", "Aldawsari"
  const glue = (s: string) => normName(s).replace(/ /g, ""), gx = glue(a), gy = glue(b);
  const tail = (s: string) => { const w = normName(s).split(" "); return w.length > 1 ? w.slice(-2).join("") : w[0]; };
  if ((tail(a).length >= 5 && gy.endsWith(tail(a))) || (tail(b).length >= 5 && gx.endsWith(tail(b)))) return 0.8;
  // a shared surname counts, a shared first name doesn't (Salem Aldawsari is not Salem Alshehri)
  if ((lx.length >= 4 && y.includes(lx)) || (ly.length >= 4 && x.includes(ly))) return 0.7;
  return 0;
}

/** Three-letter code when the provider has none: "Liverpool" -> LIV, "Real Madrid" -> RMA. */
export function teamCode(name: string, given?: string | null): string {
  if (given && /^[A-Za-z]{3}$/.test(given)) return given.toUpperCase();
  const w = normName(name).split(" ").filter(Boolean);
  if (!w.length) return name.slice(0, 3).toUpperCase();
  return (w.length === 1 ? w[0].slice(0, 3) : w[0][0] + w.at(-1)!.slice(0, 2)).toUpperCase();
}
