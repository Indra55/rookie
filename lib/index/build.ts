import "server-only";
import type { MatchBundle, MatchFormat } from "../bundle";
import { UNREACHED } from "../clock";
import { genericLedger } from "../fantasy";
import { isGoal } from "../state";
import { ApiFootballError, attachApiFootballPhotos, findMatch, hasApiFootball, type FoundMatch } from "./apifootball";
import { findEspnMatch } from "./espn";
import { IndexError, locateEvents, type OnWait, watchHighlight } from "./gemini";
import { parseScore, sanitize, type GeminiIndex } from "./gemini-schema";
import { merge } from "./merge";
import { buildSeries } from "./series";
import { teamCode } from "./teams";
import { cleanKit } from "../flags";
import { store } from "../store";
import { MAX_SECONDS, watchUrl, type VideoCheck } from "./youtube";

export const STEPS = ["Watching the highlight", "Finding the match", "Lining up the moments", "Ready"] as const;
export type Progress = (step: number) => Promise<void>;

/** Gemini's home and away the other way round, to match the fixture. */
export function flip(g: GeminiIndex): GeminiIndex {
  const sc = parseScore(g.match.finalScore);
  const other = (t?: "home" | "away") => (t === "home" ? "away" : t === "away" ? "home" : t);
  return {
    ...g,
    match: { ...g.match, home: g.match.away, away: g.match.home, colors: { home: g.match.colors.away, away: g.match.colors.home }, finalScore: sc ? `${sc[1]}-${sc[0]}` : g.match.finalScore },
    moments: g.moments.map((m) => ({ ...m, team: other(m.team) })),
  };
}

/** The goals Gemini counted, when the scoreboard never showed a final score. */
const tally = (g: GeminiIndex): [number, number] | null => {
  const goals = g.moments.filter((m) => m.type === "goal" || (m.type === "penalty_kick" && m.outcome === "scored"));
  return goals.length ? [goals.filter((m) => m.team === "home").length, goals.filter((m) => m.team === "away").length] : null;
};

/** URL -> MatchBundle. Gemini failing is fatal (clear error, retry); API-Football failing means unverified mode. */
export async function indexVideo(videoId: string, check: VideoCheck, progress: Progress, signal?: AbortSignal, onWait?: OnWait): Promise<MatchBundle> {
  const t0 = Date.now();
  await progress(0);
  // Gemini's answer is the expensive part: keep it, so a retry after a data-provider hiccup doesn't pay twice
  const rawKey = `gem2:${videoId}`; // gem: held answers with positions in seconds, which drifted
  const cached = await store.get<GeminiIndex>(rawKey);
  let g = cached ?? (await watchHighlight(watchUrl(videoId), check.duration, signal, onWait));
  if (!cached) await store.set(rawKey, g);
  // the checks are idempotent: run them again so a cached answer gets today's rules
  g = sanitize(g, check.duration ?? Math.min(MAX_SECONDS, g.video.durationSeconds));
  const duration = check.duration ?? Math.min(MAX_SECONDS, g.video.durationSeconds);
  if (check.duration == null && g.video.durationSeconds > MAX_SECONDS + 5)
    throw new IndexError(`video is ${g.video.durationSeconds}s`, `That video is ${Math.round(g.video.durationSeconds / 60)} minutes long. Rookie takes highlights up to 15 minutes.`, false);
  if (!g.match.home || !g.match.away) throw new IndexError("no teams", "The AI couldn't tell which teams are playing. Try an official highlight with a scoreboard.", false);

  await progress(1);
  let found: FoundMatch | null = null, note: string | undefined;
  const matchScore = parseScore(g.match.finalScore) ?? tally(g);

  // 1. Primary: ESPN public soccer API (zero quota, covers current 2025/26 + classics back to 2014)
  try {
    found = await findEspnMatch(g.match.home, g.match.away, matchScore, g.match.competition);
  } catch (e) {
    console.warn("espn primary:", (e as Error).message);
  }

  // 2. Backup: API-Football when ESPN doesn't cover the league/match or errors out
  if (!found) {
    if (!hasApiFootball()) {
      note = "Rookie couldn't find this match in its data provider, so these events come from an AI watching the video.";
    } else {
      try {
        found = await findMatch(g.match.home, g.match.away, matchScore, g.match.competition);
        if (!found) note = "Rookie couldn't find this match in its data provider, so these events come from an AI watching the video.";
      } catch (e) {
        const kind = e instanceof ApiFootballError ? e.kind : "network";
        note = kind === "plan" ? "The free data plan doesn't cover this season, so these events come from an AI watching the video."
          : kind === "quota" ? "Today's match data allowance is used up, so these events come from an AI watching the video."
            : "Match data wasn't reachable, so these events come from an AI watching the video.";
        console.warn("api-football backup:", (e as Error).message);
      }
    }
  }
  if (found?.swapped) g = flip(g);

  await progress(2);
  const fx = found?.fixture;
  const api = found && fx ? {
    events: found.events, lineups: found.lineups, stats: found.stats, homeId: found.home.id, awayId: found.away.id,
    goals: { home: fx.goals.home ?? 0, away: fx.goals.away ?? 0 },
    extraTime: fx.fixture.status.short === "AET" || fx.fixture.status.short === "PEN",
  } : null;
  let merged = merge(g, duration, api);
  // Goals, penalties, red cards and VAR calls the data says happened but Gemini didn't log: ask it where they
  // are, by name and minute. Kept with the Gemini answer, inside the 300 s the job has.
  if (api && merged.unplaced.length) {
    const locKey = `gemloc:${videoId}:${merged.unplaced.map((u) => u.id).join(",")}`;
    let hits = await store.get<[string, { videoT: number; confidence: number }][]>(locKey);
    if (!hits) {
      const found = await locateEvents(watchUrl(videoId), duration, merged.unplaced, 270_000 - (Date.now() - t0), signal);
      hits = found ? [...found.entries()] : [];
      if (found) await store.set(locKey, hits);
    }
    if (hits.length) merged = merge(g, duration, api, new Map(hits));
  }
  const { moments, players, segments, shapes, periodOffset, stats, clockKnown } = merged;
  const kick = moments.find((m) => m.type === "shootout_kick");
  const shootoutFrom = kick ? periodOffset["5"] + 7200 : null;
  const series = buildSeries(moments, periodOffset.total, shootoutFrom);

  const lineupColor = (id?: number) => { const c = found?.lineups.find((l) => l.team.id === id)?.team.colors?.player?.primary; return c ? `#${c.replace(/^#/, "")}` : undefined; };
  const name = { home: found?.home.name ?? g.match.home, away: found?.away.name ?? g.match.away };
  // Best-effort headshot ID enrichment via cached API-Football squads when match data came from ESPN
  if (found?.provider === "espn" && hasApiFootball()) {
    await attachApiFootballPhotos(players, name.home, name.away);
  }
  const unverifiedFormat: MatchFormat = kick || periodOffset["3"] < UNREACHED ? "knockout" : "unknown";
  const lastShown = Math.max(0, ...moments.map((m) => m.videoT ?? 0));
  const lastLive = Math.max(0, ...segments.filter((s) => s.kind === "live").map((s) => s.videoEnd));
  const fixtureScore = fx ? `${fx.goals.home}-${fx.goals.away}` : null;

  const bundle: MatchBundle = {
    id: `yt-${videoId}`,
    version: 1,
    match: {
      home: { name: name.home, code: teamCode(name.home, found?.home.code), color: g.match.colors.home || lineupColor(found?.home.id) || "#e84a3c", kit: cleanKit(g.match.kits?.home), crest: found?.home.logo },
      away: { name: name.away, code: teamCode(name.away, found?.away.code), color: g.match.colors.away || lineupColor(found?.away.id) || "#5a78ff", kit: cleanKit(g.match.kits?.away), crest: found?.away.logo },
      competition: fx?.league.name ?? g.match.competition, round: fx?.league.round, date: fx?.fixture.date.slice(0, 10),
      venue: fx?.fixture.venue?.name ? { name: fx.fixture.venue.name, city: fx.fixture.venue.city ?? undefined } : undefined,
      referee: fx?.fixture.referee ?? undefined, fixtureId: fx?.fixture.id,
      format: found ? found.format.format : unverifiedFormat, isFinal: found ? found.format.isFinal : /\bfinal\b/i.test(g.match.competition ?? "") && !/semi|quarter/i.test(g.match.competition ?? ""),
      leg: found?.format.leg, aggregate: found?.format.aggregate,
      verified: Boolean(found), provider: found ? (found.provider ?? "apifootball") : undefined, note, source: "youtube", sourceUrl: watchUrl(videoId),
      credit: found
        ? found.provider === "espn"
          ? "ESPN match data, lined up with the video by Gemini"
          : "API-Football, lined up with the video by Gemini"
        : "AI-detected by Gemini from the video",
      periodOffset,
      recapAt: Math.min(duration - 1, Math.max(clockKnown ? lastLive : 0, lastShown + 4)),
      clockKnown: clockKnown ? undefined : false,
      positions: moments.some((m) => m.positions) ? "approx" : "schematic",
    },
    video: { youtubeId: videoId, title: check.title ?? `${name.home} v ${name.away} highlights`, duration, embeddable: check.embeddable },
    moments, segments, players,
    series: { ...series, momentumBasis: "moments" },
    points: genericLedger(moments, players),
    shapes, frames: {}, events: [], jargon: [], bios: {}, stats,
  };
  // the score the bundle adds up to should be the fixture's; say so in the logs if not
  if (fixtureScore) {
    const got = moments.filter((m) => isGoal(m) && m.period < 5);
    const sum = `${got.filter((m) => m.team === "home").length}-${got.filter((m) => m.team === "away").length}`;
    if (sum !== fixtureScore) console.warn(`index ${videoId}: moments add up to ${sum}, fixture says ${fixtureScore}`);
  }
  return bundle;
}
