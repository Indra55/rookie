import "server-only";
import { flagCode } from "../flags";
import { store } from "../store";
import type { FoundMatch } from "./apifootball";
import {
  bestTeam,
  formatOf,
  nameScore,
  pickFixture,
  searchTerms,
  type AfEvent,
  type AfFixture,
  type AfLineup,
  type AfStats,
  type AfTeam,
} from "./teams";

const SEARCH_URL = "https://site.web.api.espn.com/apis/common/v3/search";
const SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer/all";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

const NATIONAL_LEAGUE = /^(fifa\.|uefa\.euro|uefa\.nations|conmebol\.america|concacaf\.gold|caf\.nations|afc\.asian|olympics|international)/i;

async function getJson<T>(url: string): Promise<T | null> {
  const key = `espn:${url}`;
  const hit = await store.get<T>(key);
  if (hit) return hit;
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12_000) });
    if (!r.ok) return null;
    const data = (await r.json()) as T;
    await store.set(key, data);
    return data;
  } catch {
    return null;
  }
}

interface EspnSearchResp {
  items?: {
    id?: string;
    displayName?: string;
    shortName?: string;
    abbreviation?: string;
    league?: string;
    logos?: { href?: string }[];
  }[];
}

/** Search ESPN soccer teams and return the best match as an AfTeam. */
export async function findEspnTeam(name: string, national?: boolean): Promise<AfTeam | null> {
  for (const term of searchTerms(name)) {
    const url = `${SEARCH_URL}?query=${encodeURIComponent(term)}&limit=10&type=team&sport=soccer`;
    const data = await getJson<EspnSearchResp>(url);
    const items = data?.items ?? [];
    const teams: AfTeam[] = [];
    for (const it of items) {
      const id = Number(it.id);
      const teamName = (it.displayName || it.shortName || "").trim();
      if (!Number.isFinite(id) || id <= 0 || !teamName) continue;
      const isNat = Boolean((it.league && NATIONAL_LEAGUE.test(it.league)) || flagCode(teamName) != null);
      teams.push({
        id,
        name: teamName,
        code: it.abbreviation ?? null,
        national: isNat,
        logo: it.logos?.[0]?.href,
      });
    }
    const picked = bestTeam(name, teams, national);
    if (picked) return picked;
  }
  return null;
}

/** Parse ESPN clock display like "45'+2'", "90'+4'", "25'", or fall back to clock.value seconds. */
export function parseEspnClock(displayValue: string | undefined, seconds: number | undefined): { elapsed: number; extra: number | null } {
  const raw = (displayValue ?? "").trim();
  const plus = /^(\d+)'?\s*\+\s*(\d+)'?$/.exec(raw);
  if (plus) return { elapsed: Number(plus[1]), extra: Number(plus[2]) };
  const plain = /^(\d+)'?$/.exec(raw);
  if (plain) return { elapsed: Number(plain[1]), extra: null };
  if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0) {
    return { elapsed: Math.max(1, Math.ceil(seconds / 60)), extra: null };
  }
  return { elapsed: 1, extra: null };
}

/** Map ESPN position abbreviation ("G", "CD-L", "AM", "ST", "RW") to API-Football's G/D/M/F. */
export function mapEspnPos(abbr: string | undefined | null): string | null {
  const a = (abbr ?? "").toUpperCase().trim();
  if (!a) return null;
  if (a === "G" || a === "GK") return "G";
  if (/(^|[- ])(D|B|CB|LB|RB|CD|SW|WB|FB)($|[- ])/.test(a) || a.endsWith("B") || a.startsWith("CD")) return "D";
  if (/(^|[- ])(F|ST|CF|SS|LW|RW|LF|RF|FW|W)($|[- ])/.test(a)) return "F";
  if (/(^|[- ])(M|CM|DM|AM|LM|RM|MF)($|[- ])/.test(a) || a.includes("M")) return "M";
  return null;
}

interface EspnScheduleEvent {
  id?: string;
  date?: string;
  season?: { year?: number };
  seasonType?: { name?: string };
  league?: { id?: string; name?: string };
  competitions?: {
    id?: string;
    date?: string;
    notes?: { headline?: string }[];
    status?: { type?: { completed?: boolean; name?: string; shortDetail?: string } };
    competitors?: {
      id?: string;
      homeAway?: "home" | "away";
      score?: { value?: number; displayValue?: string } | string;
      shootoutScore?: number;
      team?: { id?: string; displayName?: string; abbreviation?: string; color?: string; logos?: { href?: string }[] };
    }[];
  }[];
}

function readScore(s: { value?: number; displayValue?: string } | string | undefined): number | null {
  if (typeof s === "string") {
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  if (s && typeof s === "object") {
    if (typeof s.value === "number" && Number.isFinite(s.value)) return s.value;
    if (typeof s.displayValue === "string") {
      const n = Number(s.displayValue);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

function espnStatusShort(status?: { name?: string; shortDetail?: string; completed?: boolean }): string {
  const name = (status?.name ?? "").toUpperCase();
  const short = (status?.shortDetail ?? "").toUpperCase();
  if (name.includes("PEN") || short.includes("PEN")) return "PEN";
  if (name.includes("AET") || name.includes("EXTRA") || short.includes("AET")) return "AET";
  if (status?.completed || name.includes("FULL_TIME") || short === "FT") return "FT";
  return short || "NS";
}

function scheduleEventToFixture(ev: EspnScheduleEvent): AfFixture | null {
  const comp = ev.competitions?.[0];
  const home = comp?.competitors?.find((c) => c.homeAway === "home");
  const away = comp?.competitors?.find((c) => c.homeAway === "away");
  const id = Number(ev.id);
  const hid = Number(home?.id ?? home?.team?.id);
  const aid = Number(away?.id ?? away?.team?.id);
  if (!Number.isFinite(id) || !Number.isFinite(hid) || !Number.isFinite(aid)) return null;
  const hGoals = readScore(home?.score);
  const aGoals = readScore(away?.score);
  const statusShort = espnStatusShort(comp?.status?.type);
  const round = comp?.notes?.[0]?.headline || ev.seasonType?.name || "Regular Season";
  const hasPen = home?.shootoutScore != null || away?.shootoutScore != null;
  return {
    fixture: {
      id,
      date: comp?.date ?? ev.date ?? "",
      status: { short: hasPen ? "PEN" : statusShort },
    },
    league: {
      id: Number(ev.league?.id) || 0,
      name: ev.league?.name ?? "",
      season: ev.season?.year ?? new Date(ev.date || Date.now()).getUTCFullYear(),
      round,
    },
    teams: {
      home: { id: hid, name: home?.team?.displayName ?? "" },
      away: { id: aid, name: away?.team?.displayName ?? "" },
    },
    goals: { home: hGoals, away: aGoals },
    score: hasPen ? { penalty: { home: home?.shootoutScore ?? null, away: away?.shootoutScore ?? null } } : {},
  };
}

interface EspnSummary {
  header?: {
    gameNote?: string;
    league?: { id?: string; name?: string };
    season?: { year?: number };
    competitions?: {
      date?: string;
      notes?: { headline?: string }[];
      status?: { type?: { completed?: boolean; name?: string; shortDetail?: string } };
      competitors?: {
        id?: string;
        homeAway?: "home" | "away";
        score?: string;
        team?: { id?: string; displayName?: string; abbreviation?: string; color?: string; logos?: { href?: string }[] };
      }[];
    }[];
  };
  gameInfo?: {
    venue?: { fullName?: string; address?: { city?: string } };
    officials?: { displayName?: string }[];
  };
  keyEvents?: {
    type?: { id?: string; text?: string; type?: string };
    clock?: { value?: number; displayValue?: string };
    period?: { number?: number };
    team?: { id?: string; displayName?: string };
    scoringPlay?: boolean;
    shootout?: boolean;
    ownGoal?: boolean;
    penaltyKick?: boolean;
    yellowCard?: boolean;
    redCard?: boolean;
    text?: string;
    participants?: { athlete?: { id?: string; displayName?: string } }[];
  }[];
  rosters?: {
    homeAway?: "home" | "away";
    formation?: string;
    team?: { id?: string; displayName?: string; color?: string };
    roster?: {
      starter?: boolean;
      jersey?: string;
      formationPlace?: string;
      position?: { abbreviation?: string };
      athlete?: { id?: string; displayName?: string };
    }[];
  }[];
  boxscore?: {
    teams?: {
      team?: { id?: string };
      statistics?: { name?: string; label?: string; displayValue?: string }[];
    }[];
  };
}

/** Assign API-Football-style "row:col" grid coordinates from ESPN's formation + formationPlace (1..11). */
export function assignEspnGrids(
  starters: { pos: string | null; formationPlace?: string }[],
  formation: string | null | undefined,
): (string | null)[] {
  if (!starters.length) return [];
  const parsed = (formation ?? "")
    .split("-")
    .map((n) => Number(n.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  const outfieldCount = starters.length - 1;
  const rows =
    parsed.length > 0 && parsed.reduce((a, b) => a + b, 0) === outfieldCount
      ? [1, ...parsed]
      : null;

  // Order indices back-to-front using formationPlace when available, else G -> D -> M -> F
  const posRank = (p: string | null) => (p === "G" ? 0 : p === "D" ? 1 : p === "M" ? 2 : p === "F" ? 3 : 2);
  const order = starters.map((_, idx) => idx).sort((a, b) => {
    const pa = Number(starters[a].formationPlace);
    const pb = Number(starters[b].formationPlace);
    if (Number.isFinite(pa) && pa > 0 && Number.isFinite(pb) && pb > 0) return pa - pb;
    return posRank(starters[a].pos) - posRank(starters[b].pos) || a - b;
  });

  const out: (string | null)[] = Array(starters.length).fill(null);
  if (rows) {
    let cursor = 0;
    for (let r = 0; r < rows.length; r++) {
      for (let c = 1; c <= rows[r] && cursor < order.length; c++, cursor++) {
        out[order[cursor]] = `${r + 1}:${c}`;
      }
    }
    return out;
  }

  // Fallback grouping by G / D / M / F when formation string is missing or unusual
  const buckets = new Map<number, number[]>();
  for (const idx of order) {
    const r = posRank(starters[idx].pos) + 1;
    const list = buckets.get(r) ?? [];
    list.push(idx);
    buckets.set(r, list);
  }
  let rowNum = 1;
  for (const r of [...buckets.keys()].sort((a, b) => a - b)) {
    const list = buckets.get(r)!;
    list.forEach((idx, i) => {
      out[idx] = `${rowNum}:${i + 1}`;
    });
    rowNum++;
  }
  return out;
}
/** Convert an ESPN match summary payload into API-Football-compatible events, lineups, and team stats. */
export function mapEspnSummary(
  sum: EspnSummary,
  fixture: AfFixture,
): { fixture: AfFixture; events: AfEvent[]; lineups: AfLineup[]; stats: AfStats[]; teamColors: Map<number, string>; teamLogos: Map<number, string> } {
  const teamColors = new Map<number, string>();
  const teamLogos = new Map<number, string>();
  const comp = sum.header?.competitions?.[0];
  for (const c of comp?.competitors ?? []) {
    const tid = Number(c.id ?? c.team?.id);
    if (!Number.isFinite(tid)) continue;
    if (c.team?.color) teamColors.set(tid, c.team.color.replace(/^#/, ""));
    if (c.team?.logos?.[0]?.href) teamLogos.set(tid, c.team.logos[0].href);
  }

  const enriched: AfFixture = {
    ...fixture,
    fixture: {
      ...fixture.fixture,
      referee: sum.gameInfo?.officials?.[0]?.displayName ?? fixture.fixture.referee,
      venue: sum.gameInfo?.venue?.fullName
        ? { name: sum.gameInfo.venue.fullName, city: sum.gameInfo.venue.address?.city ?? null }
        : fixture.fixture.venue,
    },
    league: {
      ...fixture.league,
      name: sum.header?.league?.name || fixture.league.name,
      round: sum.header?.gameNote || comp?.notes?.[0]?.headline || fixture.league.round,
    },
  };

  const events: AfEvent[] = [];
  for (const ke of sum.keyEvents ?? []) {
    const kind = (ke.type?.type ?? "").toLowerCase();
    const label = (ke.type?.text ?? "").toLowerCase();
    const txt = ke.text ?? "";
    const teamId = Number(ke.team?.id);
    if (!Number.isFinite(teamId) || teamId <= 0) continue;
    const teamName = ke.team?.displayName || (teamId === enriched.teams.home.id ? enriched.teams.home.name : enriched.teams.away.name);
    const p0 = ke.participants?.[0]?.athlete;
    const p1 = ke.participants?.[1]?.athlete;
    const player = { id: p0?.id ? Number(p0.id) : null, name: p0?.displayName ?? null };
    const assist = { id: p1?.id ? Number(p1.id) : null, name: p1?.displayName ?? null };
    const time = parseEspnClock(ke.clock?.displayValue, ke.clock?.value);
    const isShootout = Boolean(ke.shootout || ke.period?.number === 5 || kind.includes("shootout"));

    if (isShootout && (ke.scoringPlay || kind.includes("goal") || kind.includes("penalty") || label.includes("penalty"))) {
      events.push({
        time: { elapsed: 120, extra: null },
        team: { id: teamId, name: teamName },
        player,
        assist: { id: null, name: null },
        type: "Goal",
        detail: ke.scoringPlay ? "Penalty" : "Missed Penalty",
        comments: "Penalty Shootout",
      });
      continue;
    }

    if (ke.scoringPlay || kind.includes("goal") || kind === "penalty-scored" || kind === "own-goal") {
      const own = Boolean(ke.ownGoal || kind.includes("own") || /own goal/i.test(label) || /own goal/i.test(txt));
      const pen = Boolean(ke.penaltyKick || kind.includes("penalty") || /penalty/i.test(label) || /converts the penalty/i.test(txt));
      const hasAssist = !own && !pen && assist.id != null && (/assisted by/i.test(txt) || ke.participants?.length === 2);
      events.push({
        time,
        team: { id: teamId, name: teamName },
        player,
        assist: hasAssist ? assist : { id: null, name: null },
        type: "Goal",
        detail: own ? "Own Goal" : pen ? "Penalty" : "Normal Goal",
        comments: null,
      });
      continue;
    }

    if (kind.includes("penalty-missed") || kind.includes("penalty-saved") || /missed penalty|penalty saved/i.test(label)) {
      events.push({
        time,
        team: { id: teamId, name: teamName },
        player,
        assist: { id: null, name: null },
        type: "Goal",
        detail: "Missed Penalty",
        comments: null,
      });
      continue;
    }

    if (ke.yellowCard || ke.redCard || kind.includes("card")) {
      const secondYellow = /second yellow|yellow-red|red-card-second/i.test(`${kind} ${label} ${txt}`);
      const isRed = Boolean(ke.redCard || kind.includes("red") || /red card/i.test(label));
      const reason = /for (?:a )?([^.]+)\.?$/i.exec(txt)?.[1]?.trim() ?? null;
      events.push({
        time,
        team: { id: teamId, name: teamName },
        player,
        assist: { id: null, name: null },
        type: "Card",
        detail: secondYellow ? "Second Yellow card" : isRed ? "Red Card" : "Yellow Card",
        comments: reason,
      });
      continue;
    }

    if (kind.includes("substitution") || label === "substitution") {
      events.push({
        time,
        team: { id: teamId, name: teamName },
        player,
        assist,
        type: "subst",
        detail: "Substitution",
        comments: /injur/i.test(txt) ? "Injury" : null,
      });
      continue;
    }

    if (kind.includes("var") || /\bvar\b/i.test(label)) {
      events.push({
        time,
        team: { id: teamId, name: teamName },
        player,
        assist: { id: null, name: null },
        type: "Var",
        detail: ke.type?.text || "VAR Decision",
        comments: txt || null,
      });
    }
  }

  const lineups: AfLineup[] = [];
  for (const r of sum.rosters ?? []) {
    const tid = Number(r.team?.id);
    if (!Number.isFinite(tid) || tid <= 0) continue;
    const color = r.team?.color?.replace(/^#/, "") ?? teamColors.get(tid);
    const mapEntry = (p: NonNullable<typeof r.roster>[number], grid: string | null = null) => ({
      player: {
        id: Number(p.athlete?.id) || 0,
        name: p.athlete?.displayName ?? "",
        number: p.jersey ? Number(p.jersey) || null : null,
        pos: mapEspnPos(p.position?.abbreviation),
        grid,
      },
    });
    const rows = (r.roster ?? []).filter((p) => p.athlete?.id && p.athlete?.displayName);
    const starterRows = rows.filter((p) => p.starter);
    const grids = assignEspnGrids(
      starterRows.map((p) => ({ pos: mapEspnPos(p.position?.abbreviation), formationPlace: p.formationPlace })),
      r.formation,
    );
    lineups.push({
      team: {
        id: tid,
        name: r.team?.displayName ?? "",
        colors: color ? { player: { primary: color } } : null,
      },
      formation: r.formation ?? null,
      startXI: starterRows.map((p, idx) => mapEntry(p, grids[idx] ?? null)),
      substitutes: rows.filter((p) => !p.starter).map((p) => mapEntry(p)),
    });
  }

  const stats: AfStats[] = [];
  for (const bt of sum.boxscore?.teams ?? []) {
    const tid = Number(bt.team?.id);
    if (!Number.isFinite(tid) || tid <= 0) continue;
    stats.push({
      team: { id: tid },
      statistics: (bt.statistics ?? [])
        .filter((s) => s.label && s.displayValue != null)
        .map((s) => ({ type: s.label!, value: s.displayValue! })),
    });
  }

  return { fixture: enriched, events, lineups, stats, teamColors, teamLogos };
}

/**
 * Fallback match resolver using ESPN's public soccer API (no key or daily quota).
 * Returns the same `FoundMatch` shape as API-Football so downstream merge/UI stays unchanged.
 */
export async function findEspnMatch(
  home: string,
  away: string,
  score: [number, number] | null,
  competition?: string,
): Promise<FoundMatch | null> {
  const [h, a] = await Promise.all([findEspnTeam(home), findEspnTeam(away)]);
  if (!h || !a || h.id === a.id) return null;

  const nowYear = new Date().getUTCFullYear();
  const seenIds = new Set<number>();
  const h2h: AfFixture[] = [];

  const collectSeasons = async (years: number[]) => {
    const schedules = await Promise.all(
      years.map((yr) => getJson<{ events?: EspnScheduleEvent[] }>(`${SITE_BASE}/teams/${h.id}/schedule?season=${yr}`)),
    );
    for (const sch of schedules) {
      for (const ev of sch?.events ?? []) {
        const fx = scheduleEventToFixture(ev);
        if (!fx || seenIds.has(fx.fixture.id)) continue;
        const oppId = fx.teams.home.id === h.id ? fx.teams.away.id : fx.teams.away.id === h.id ? fx.teams.home.id : null;
        const oppName = fx.teams.home.id === h.id ? fx.teams.away.name : fx.teams.home.name;
        if (oppId == null) continue;
        if (oppId !== a.id && nameScore(away, oppName) < 0.75) continue;
        seenIds.add(fx.fixture.id);
        h2h.push(fx);
      }
    }
  };

  // Pass 1: recent 7 seasons (fast); Pass 2: classic seasons back to 2014 if no matching score was found yet
  const recent = Array.from({ length: 7 }, (_, i) => nowYear - i);
  await collectSeasons(recent);
  let pick = pickFixture(h2h, h.id, score, competition);
  if (!pick.fixture) {
    const olderStart = nowYear - 7;
    const older: number[] = [];
    for (let yr = olderStart; yr >= 2014; yr--) older.push(yr);
    if (older.length) {
      await collectSeasons(older);
      pick = pickFixture(h2h, h.id, score, competition);
    }
  }
  if (!pick.fixture) return null;

  const sum = await getJson<EspnSummary>(`${SITE_BASE}/summary?event=${pick.fixture.fixture.id}`);
  if (!sum) return null;

  const mapped = mapEspnSummary(sum, pick.fixture);
  const fh: AfTeam = pick.fixture.teams.home.id === h.id ? { ...h } : { ...a };
  const fa: AfTeam = pick.fixture.teams.home.id === h.id ? { ...a } : { ...h };
  fh.logo = fh.logo ?? mapped.teamLogos.get(fh.id);
  fa.logo = fa.logo ?? mapped.teamLogos.get(fa.id);

  return {
    fixture: mapped.fixture,
    alternatives: pick.alternatives,
    swapped: pick.swapped,
    home: fh,
    away: fa,
    events: mapped.events,
    lineups: mapped.lineups,
    stats: mapped.stats,
    format: formatOf(mapped.fixture, h2h),
    provider: "espn",
  };
}
