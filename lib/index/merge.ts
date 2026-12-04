import type { ConceptId } from "@/config/concepts";
import type { MatchBundle, Shape } from "../bundle";
import { parseClock, PERIOD_START, segmentAt, UNREACHED } from "../clock";
import type { Moment, MomentType, Player, Segment, Team, XY } from "../types";
import type { GeminiIndex, GeminiMoment } from "./gemini-schema";
import { buildSegments, periodFor, wentToExtraTime } from "./segments";
import { personScore, shortName, type AfEvent, type AfLineup, type AfStats } from "./teams";

/**
 * API-Football says what happened (who, which team, which minute). Gemini says when it is on screen,
 * and adds what only the pictures show (offsides, chances, saves, VAR checks).
 *
 * Everything here is pure and works in the highlight's final orientation: callers flip Gemini's
 * home/away first when the fixture has them the other way round.
 */
export interface ApiSide {
  events: AfEvent[]; lineups: AfLineup[]; stats: AfStats[];
  homeId: number; awayId: number;
  /** Full-time goals from the fixture, to check own-goal direction. */
  goals: { home: number; away: number };
  /** The fixture finished AET or on penalties. */
  extraTime: boolean;
}
export interface Merged {
  moments: Moment[]; players: Player[]; segments: Segment[]; shapes: Shape[];
  periodOffset: MatchBundle["match"]["periodOffset"]; stats?: MatchBundle["stats"]; clockKnown: boolean;
  /** Key API events the video position of which is still unknown. */
  unplaced: Unplaced[];
}

const PERIOD_END: Record<number, number> = { 1: 2700, 2: 5400, 3: 6300, 4: 7200 };
const MATCH_WINDOW = 120; // seconds of match clock either side when pairing an API event with a Gemini moment
const VIDEO_WINDOW = 20; // seconds of video, when Gemini's moment has no clock to compare
const KEEP_VISUAL = 0.6, KEEP_UNVERIFIED = 0.7, CALLABLE = 0.7;

const GEM_TO_TYPE: Record<GeminiMoment["type"], MomentType> = {
  goal: "goal", disallowed_goal: "var_check", offside: "offside", yellow_card: "card", red_card: "card",
  penalty_awarded: "penalty_awarded", penalty_kick: "penalty_kick", shootout_kick: "shootout_kick",
  var_check: "var_check", big_chance: "big_chance", big_save: "big_save", substitution: "substitution",
};
const CONCEPT: Record<MomentType, ConceptId> = {
  goal: "goal", penalty_awarded: "penalty", penalty_kick: "penalty", shootout_kick: "shootout", offside: "offside", card: "yellow_card",
  big_chance: "big_chance", big_save: "save", advantage: "advantage", free_kick: "free_kick", handball: "handball",
  substitution: "substitution", added_time: "added_time", extra_time: "extra_time", var_check: "var",
};
const IMPORTANCE: Partial<Record<MomentType, 1 | 2 | 3>> = { goal: 3, penalty_awarded: 3, penalty_kick: 3, shootout_kick: 3, extra_time: 3, substitution: 1 };
const OUTCOME = { scored: "Goal", saved: "Saved", missed: "Off T" } as const;

/** API minute -> broadcast clock in seconds (middle of the minute) and period. */
export function apiClock(e: Pick<AfEvent, "time">): { period: number; clock: number } {
  const { elapsed, extra } = e.time;
  const period = elapsed <= 45 ? 1 : elapsed <= 90 ? 2 : elapsed <= 105 ? 3 : 4;
  const clock = extra ? elapsed * 60 + (extra - 1) * 60 + 30 : Math.max(PERIOD_START[period], (elapsed - 1) * 60 + 30);
  return { period, clock };
}
const isShootoutEvent = (e: AfEvent) => /shoot-?out/i.test(e.comments ?? "");

/** Offsets so match time never goes backwards: each period starts after the latest clock seen in the one before. */
export function offsetsFor(maxClock: Record<number, number>, lastPeriod: number): Merged["periodOffset"] {
  const off: Record<string, number> = { 1: 0 };
  for (let p = 2; p <= 5; p++) {
    if (p > lastPeriod) { off[p] = UNREACHED; continue; }
    const prevEnd = Math.max(maxClock[p - 1] ?? 0, PERIOD_END[p - 1]) + off[p - 1];
    off[p] = Math.max(0, prevEnd - PERIOD_START[p]);
  }
  const end = Math.max(maxClock[lastPeriod] ?? 0, PERIOD_END[lastPeriod] ?? PERIOD_START[lastPeriod]);
  return { "1": off[1], "2": off[2], "3": off[3], "4": off[4], "5": off[5], total: Math.round(end + off[lastPeriod] + 30) } as Merged["periodOffset"];
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * Clock readings worked out from the moments, for when the video's own are few or missing (some broadcasters
 * hide the clock, some models skip it). Highlights run in match order, so API-Football's goals and cards are
 * paired in order with what Gemini saw, by kind and team: each pair says "this second of video is this minute".
 */
export function anchorSamples(g: GeminiIndex, api: ApiSide | null): { videoT: number; clock: string }[] {
  const out: { videoT: number; clock: string }[] = [];
  // Gemini's own clock on a moment is a reading too
  for (const m of g.moments) if (m.clock && !m.isReplay) out.push({ videoT: m.videoT, clock: m.clock });
  if (!api) return out;
  const kind = (t: string) => (t === "goal" || t === "penalty_kick" ? "goal" : t === "yellow_card" || t === "red_card" ? "card" : null);
  const seen = g.moments.filter((m) => kind(m.type) && !(m.type === "penalty_kick" && m.outcome && m.outcome !== "scored")).sort((a, b) => a.videoT - b.videoT);
  const side = (id: number) => (id === api.homeId ? "home" : id === api.awayId ? "away" : null);
  let from = 0;
  for (const e of api.events) {
    if (isShootoutEvent(e)) continue;
    const k = e.type === "Goal" && !/missed/i.test(e.detail) ? "goal" : e.type === "Card" ? "card" : null;
    if (!k) continue;
    // an own goal shows up on screen for the side it counts for, which API-Football files under the scorer's team
    const team = /own goal/i.test(e.detail) ? null : side(e.team.id);
    const i = seen.findIndex((m, j) => j >= from && kind(m.type) === k && (!team || !m.team || m.team === team));
    if (i < 0) continue;
    from = i + 1;
    if (!seen[i].clock) out.push({ videoT: seen[i].videoT, clock: mmss(apiClock(e).clock) });
  }
  return out;
}

/** API events that matter but aren't on the video yet, keyed by their index in api.events: what the locate pass asks Gemini about. */
export interface Unplaced { id: string; minute: string; what: string }
const LOCATE_TYPES = new Set<MomentType>(["goal", "penalty_kick", "var_check"]);

/** `located`: video positions Gemini gave for API events it was asked about by name, keyed like Unplaced.id. */
export function merge(g: GeminiIndex, duration: number, api: ApiSide | null, located?: Map<string, { videoT: number; confidence: number }>): Merged {
  const unplaced: Unplaced[] = [];
  const kickTimes = g.moments.filter((m) => m.type === "shootout_kick").map((m) => m.videoT);
  const apiKicks = api?.events.filter(isShootoutEvent) ?? [];
  const extraTime = api ? api.extraTime : wentToExtraTime(g.clockSamples, kickTimes);
  // the video's own clock readings first; with fewer than a handful, the moments fill in
  const samples = g.clockSamples.length >= 6 ? g.clockSamples : [...g.clockSamples, ...anchorSamples(g, api)];
  let segments = buildSegments(samples, duration, kickTimes, extraTime);
  // No clock anywhere and no fixture to borrow minutes from: match time runs with the video, so the score
  // still builds up in order, and the page hides minutes rather than invent them.
  const clockKnown = api != null || segments.some((s) => s.kind === "live");
  if (!clockKnown) segments = [{ id: "s00", kind: "live", period: 1, videoStart: 0, videoEnd: duration, clockStart: 0, clockEnd: duration }];

  // --- the clock: which periods were played and how far each ran
  const maxClock: Record<number, number> = {};
  const seen = (p: number, c: number) => { maxClock[p] = Math.max(maxClock[p] ?? 0, c); };
  for (const s of segments) if (s.kind === "live") seen(s.period, s.clockEnd);
  for (const e of api?.events ?? []) if (!isShootoutEvent(e)) { const c = apiClock(e); seen(c.period, c.clock); }
  /**
   * A moment's own clock reading, with its period taken from the segment map when the two agree: a bare
   * "51:27" said during first-half added time on a running clock belongs to the first half, not the second.
   */
  const ownClock = (m: GeminiMoment): { period: number; clock: number } | null => {
    const c = m.clock ? parseClock(m.clock) : null;
    if (!c) return null;
    // the live run this reading belongs to: same clock-minus-video offset, close by on the video
    const run = segments.find((s) => s.kind === "live" && Math.abs((s.clockStart - s.videoStart) - (c.clock - m.videoT)) <= 8
      && m.videoT >= s.videoStart - 30 && m.videoT <= s.videoEnd + 30);
    return { period: run ? run.period : periodFor(c.clock, c.stoppageOf, extraTime), clock: c.clock };
  };
  for (const m of g.moments) { const c = ownClock(m); if (c) seen(c.period, c.clock); }
  const shootout = kickTimes.length > 0 || apiKicks.length > 0;
  if (shootout) seen(5, Math.max(7200 + 60 * Math.max(kickTimes.length, apiKicks.length), segments.find((s) => s.period === 5)?.clockEnd ?? 0));
  // a shootout or extra time implies both halves of extra time were played
  if (extraTime || shootout) { seen(3, PERIOD_END[3]); seen(4, PERIOD_END[4]); }
  const lastPeriod = Math.max(2, ...Object.keys(maxClock).map(Number));
  const periodOffset = clockKnown ? offsetsFor(maxClock, lastPeriod)
    : { "1": 0, "2": UNREACHED, "3": UNREACHED, "4": UNREACHED, "5": UNREACHED, total: Math.ceil(duration) } as Merged["periodOffset"];
  const toMatchT = (p: number, c: number) => c + periodOffset[String(p) as "1"];

  // The last second of the video is full time. Highlights often stop before the last goals (or show them
  // only as replays), and the score should be final by the time the recap opens. A shootout already ends
  // on its own post segment.
  if (clockKnown && lastPeriod < 5 && segments.length) {
    const endClock = Math.max(maxClock[lastPeriod] ?? 0, PERIOD_END[lastPeriod]);
    const last = segments[segments.length - 1];
    const fullTime = { kind: "post" as const, period: lastPeriod, clockStart: endClock, clockEnd: endClock };
    const cut = Math.max(last.videoStart + (last.videoEnd - last.videoStart) / 2, last.videoEnd - 1);
    const tail = { ...last, ...fullTime, id: `s${String(segments.length).padStart(2, "0")}`, videoStart: cut };
    if (last.kind === "live") last.clockEnd = last.clockStart + (cut - last.videoStart);
    last.videoEnd = cut;
    segments.push(tail);
  }

  const at = (videoT: number) => {
    const s = segmentAt(videoT, segments);
    const clock = s.kind === "live" ? Math.min(s.clockStart + Math.max(0, videoT - s.videoStart), s.clockEnd) : s.clockEnd;
    return { seg: s, period: s.period, clock, matchT: toMatchT(s.period, clock), live: s.kind === "live" };
  };
  /** Gemini's moment on the match clock: its own reading first, else where the segment map puts its videoT. */
  const gemClock = (m: GeminiMoment): { period: number; clock: number } | null => {
    const c = ownClock(m);
    if (c) return c;
    const a = at(m.videoT);
    return a.live ? { period: a.period, clock: a.clock } : null;
  };
  /** Where a stretch of match clock is on screen, if anywhere: the end of the overlap, so a card never shows before the action. */
  const onScreen = (period: number, lo: number, hi: number): { videoT: number; seg: Segment } | null => {
    for (const s of segments) {
      if (s.kind !== "live" || s.period !== period || s.clockEnd < lo || s.clockStart > hi) continue;
      return { videoT: Math.round((s.videoStart + (Math.min(hi, s.clockEnd) - s.clockStart)) * 10) / 10, seg: s };
    }
    return null;
  };

  // --- players
  const players: Player[] = [];
  const shapes: Shape[] = [];
  const sideOfTeam = (id: number): Team | null => (id === api?.homeId ? "home" : id === api?.awayId ? "away" : null);
  for (const l of api?.lineups ?? []) {
    const team = sideOfTeam(l.team.id);
    if (!team) continue;
    const add = (x: AfLineup["startXI"][number], starter: boolean) => {
      if (x.player.id == null || players.some((p) => p.id === x.player.id)) return;
      players.push({ id: x.player.id, name: x.player.name, short: shortName(x.player.name), number: x.player.number ?? 0, team, position: POS[x.player.pos ?? ""] ?? "Midfielder", starter });
    };
    l.startXI.forEach((x) => add(x, true));
    l.substitutes.forEach((x) => add(x, false));
    const xi = l.startXI.filter((x) => x.player.id != null).map((x) => ({ pl: x.player.id, pos: POS[x.player.pos ?? ""] ?? "Midfielder", at: gridSpot(x.player.grid, l.startXI) }));
    if (xi.length) shapes.push({ team, t: 0, formation: l.formation ?? "", xi });
  }
  let synthetic = 0;
  const playerFor = (name: string | null | undefined, team: Team | null, apiId?: number | null): number | null => {
    if (apiId != null && players.some((p) => p.id === apiId)) return apiId;
    if (!name) return null;
    let best: Player | null = null, score = 0;
    for (const p of players) {
      if (team && p.team !== team) continue;
      const s = personScore(name, p.name);
      if (s > score) { best = p; score = s; }
    }
    if (best && score >= 0.7) return best.id;
    if (apiId != null && team) { players.push({ id: apiId, name, short: shortName(name), number: 0, team, position: "", starter: false }); return apiId; }
    if (!team) return null;
    // a name Gemini read off the screen that no lineup has: keep it, with a negative id so it can't clash
    const id = -(++synthetic);
    players.push({ id, name, short: shortName(name), number: 0, team, position: "", starter: false });
    return id;
  };

  const moments: Moment[] = [];
  const base = (type: MomentType, period: number, clock: number, team: Team | null, source: Moment["source"]): Moment => ({
    id: "", type, concept: CONCEPT[type], period, minute: Math.floor(clock / 60), second: Math.round(clock % 60), matchT: toMatchT(period, clock),
    videoT: null, segmentId: null, team, player: null, location: null, endLocation: null, xg: null, card: null, outcome: null,
    importance: IMPORTANCE[type] ?? 2, callable: false, source,
  });
  const place = (m: Moment, videoT: number, maxLagS: number) => {
    const a = at(videoT);
    m.videoT = Math.round(videoT * 10) / 10;
    m.segmentId = a.seg.id;
    // the moment must count by the time its card shows, so match time can't run ahead of the picture
    if (a.matchT < m.matchT && m.matchT - a.matchT <= maxLagS) m.matchT = Math.round(a.matchT * 10) / 10;
  };
  const withGemini = (m: Moment, gm: GeminiMoment) => {
    place(m, gm.videoT, 600);
    if (gm.positions) m.positions = pos(gm.positions);
    // only what Gemini alone saw shows its words; a verified moment's names come from the data (Gemini once called Mbappé "Joselu")
    if (gm.description && m.source === "gemini") m.desc = gm.description;
    if ((m.type === "penalty_kick" || m.type === "shootout_kick") && gm.confidence >= CALLABLE) { m.callable = true; m.callAt = Math.max(0, Math.round((gm.videoT - 4) * 10) / 10); }
  };

  const used = new Set<GeminiMoment>();
  const gemOf = (types: GeminiMoment["type"][], team: Team | null, period: number, clock: number, video: number | null): GeminiMoment | null => {
    let best: GeminiMoment | null = null, bestD = Infinity;
    for (const gm of g.moments) {
      if (used.has(gm) || !types.includes(gm.type) || (team && gm.team && gm.team !== team)) continue;
      const c = gemClock(gm);
      const d = c ? (c.period === period ? Math.abs(c.clock - clock) : Infinity) : video != null ? Math.abs(gm.videoT - video) * (MATCH_WINDOW / VIDEO_WINDOW) : Infinity;
      if (d <= MATCH_WINDOW && d < bestD) { best = gm; bestD = d; }
    }
    if (best) used.add(best);
    return best;
  };

  /**
   * Goals, penalties and cards, paired as two sequences rather than one event at a time. Highlights run in
   * match order, so a pairing that crosses over is always wrong: greedy nearest-match once swapped two
   * goals 14 s apart (Carvajal's goal sat at a cut, where the next clock run made it look like the 80th
   * minute). An alignment keeps the order and lets either side skip (not in the clip; Gemini imagined it).
   * Events it decides on, matched or skipped, don't go through gemOf.
   */
  const aligned = new Map<number, GeminiMoment | null>();
  if (api) {
    type Want = { ei: number; kinds: GeminiMoment["type"][]; team: Team | null; period: number; clock: number };
    const want: Want[] = [];
    for (const [ei, e] of api.events.entries()) {
      if (isShootoutEvent(e)) continue;
      const { period, clock } = apiClock(e), detail = e.detail ?? "", team = sideOfTeam(e.team.id);
      if (e.type === "Goal" && /missed penalty/i.test(detail)) want.push({ ei, kinds: ["penalty_kick"], team, period, clock });
      else if (e.type === "Goal") {
        const own = /own goal/i.test(detail), shooter = players.find((p) => p.id === e.player.id);
        const forTeam: Team | null = own ? (shooter ? (shooter.team === "home" ? "away" : "home") : null) : team;
        want.push({ ei, kinds: /penalty/i.test(detail) ? ["penalty_kick", "goal"] : ["goal"], team: forTeam, period, clock });
      } else if (e.type === "Card") want.push({ ei, kinds: /yellow/i.test(detail) && !/second/i.test(detail) ? ["yellow_card"] : ["red_card", "yellow_card"], team, period, clock });
    }
    const kinds = new Set(want.flatMap((w) => w.kinds));
    const seen = g.moments.filter((m) => kinds.has(m.type) && !m.isReplay).sort((a, b) => a.videoT - b.videoT);
    const SKIP = 1;
    const cost = (w: Want, gm: GeminiMoment): number => {
      if (!w.kinds.includes(gm.type) || (w.team && gm.team && gm.team !== w.team)) return Infinity;
      if (w.kinds[0] === "penalty_kick" && w.kinds.length === 1 && gm.outcome === "scored") return Infinity;
      const c = ownClock(gm);
      if (!c) return 0.3; // no clock of its own: the order decides
      if (c.period !== w.period) return Infinity;
      const d = Math.abs(c.clock - w.clock);
      return d > 600 ? Infinity : d / 600;
    };
    // dp[i][j]: cheapest way to settle the first i wanted events against the first j Gemini moments
    const n = want.length, k = seen.length;
    const dp = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: k + 1 }, (_, j) => (i + j) * SKIP));
    for (let i = 1; i <= n; i++) for (let j = 1; j <= k; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + SKIP, dp[i][j - 1] + SKIP, dp[i - 1][j - 1] + cost(want[i - 1], seen[j - 1]));
    for (let i = n, j = k; i > 0 || j > 0;) {
      if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + cost(want[i - 1], seen[j - 1])) { aligned.set(want[i - 1].ei, seen[j - 1]); used.add(seen[j - 1]); i--; j--; }
      else if (i > 0 && dp[i][j] === dp[i - 1][j] + SKIP) { aligned.set(want[i - 1].ei, null); i--; }
      else j--;
    }
  }
  const settled = (ei: number, fallback: () => GeminiMoment | null) => (aligned.has(ei) ? aligned.get(ei)! : fallback());

  if (api) {
    // who is on the pitch, to tell the player coming on from the one going off
    const onPitch = new Set(players.filter((p) => p.starter).map((p) => p.id));
    for (const [ei, e] of api.events.entries()) {
      if (isShootoutEvent(e)) continue;
      const team = sideOfTeam(e.team.id);
      const { period, clock } = apiClock(e);
      const guess = onScreen(period, clock - 30, clock + 30);
      const type = e.type.toLowerCase(), detail = e.detail ?? "";
      let m: Moment | null = null, gm: GeminiMoment | null = null;
      if (type === "goal" && /missed penalty/i.test(detail)) {
        m = base("penalty_kick", period, clock, team, "api_football");
        gm = settled(ei, () => gemOf(["penalty_kick"], team, period, clock, guess?.videoT ?? null));
        m.outcome = gm?.outcome === "saved" ? "Saved" : gm?.outcome === "missed" ? "Off T" : "Missed";
        m.player = playerFor(e.player.name, team, e.player.id);
      } else if (type === "goal") {
        const pen = /penalty/i.test(detail), own = /own goal/i.test(detail);
        const shooter = players.find((p) => p.id === e.player.id);
        // an own goal counts for the other side of the player who scored it
        const forTeam: Team | null = own && shooter ? (shooter.team === "home" ? "away" : "home") : team;
        m = base(pen ? "penalty_kick" : "goal", period, clock, forTeam, "api_football");
        if (pen) m.outcome = "Goal";
        if (own) m.ownGoal = true;
        m.player = playerFor(e.player.name, own ? (shooter?.team ?? null) : forTeam, e.player.id);
        if (!own && e.assist.id != null) m.assist = playerFor(e.assist.name, forTeam, e.assist.id) ?? undefined;
        gm = settled(ei, () => gemOf(pen ? ["penalty_kick", "goal"] : ["goal"], forTeam, period, clock, guess?.videoT ?? null));
      } else if (type === "card") {
        m = base("card", period, clock, team, "api_football");
        m.card = /second yellow/i.test(detail) ? "second_yellow" : /red/i.test(detail) ? "red" : "yellow";
        m.concept = m.card === "yellow" ? "yellow_card" : "red_card";
        if (m.card !== "yellow") m.importance = 3;
        m.player = playerFor(e.player.name, team, e.player.id);
        // "Foul", "Argument", "Time wasting", "Professional foul last man": why the ref showed it
        if (e.comments?.trim()) m.reason = e.comments.trim();
        gm = settled(ei, () => gemOf(m!.card === "yellow" ? ["yellow_card"] : ["red_card", "yellow_card"], team, period, clock, guess?.videoT ?? null));
      } else if (type === "subst") {
        m = base("substitution", period, clock, team, "api_football");
        const a = playerFor(e.player.name, team, e.player.id), b = playerFor(e.assist.name, team, e.assist.id);
        // API-Football isn't consistent about which of the two is coming on, so ask the lineup
        const [off, on] = a != null && onPitch.has(a) ? [a, b] : b != null && onPitch.has(b) ? [b, a] : [a, b];
        m.player = off; m.on = on ?? undefined;
        if (off != null) onPitch.delete(off);
        if (on != null) onPitch.add(on);
        if (/injur/i.test(e.comments ?? "")) m.reason = "Injury";
        gm = gemOf(["substitution"], team, period, clock, guess?.videoT ?? null);
      } else if (type === "var") {
        m = base("var_check", period, clock, team, "api_football");
        m.outcome = /cancel|disallow/i.test(detail) ? "Overturned" : /penalty confirmed/i.test(detail) ? "Penalty" : /goal confirmed/i.test(detail) ? "Stands" : null;
        m.note = detail;
        m.player = playerFor(e.player.name, team, e.player.id);
        gm = gemOf(["var_check", "disallowed_goal", "penalty_awarded"], null, period, clock, guess?.videoT ?? null);
      }
      if (!m) continue;
      const asked = located?.get(String(ei));
      if (gm) withGemini(m, gm);
      else if (asked) {
        place(m, asked.videoT, 600);
        if (m.type === "penalty_kick" && asked.confidence >= CALLABLE) { m.callable = true; m.callAt = Math.max(0, Math.round((asked.videoT - 4) * 10) / 10); }
      } else if (guess) place(m, guess.videoT, 90);
      if (m.videoT == null && (LOCATE_TYPES.has(m.type) || (m.type === "card" && m.card !== "yellow"))) {
        const who = e.player.name ? ` by ${e.player.name}` : "";
        unplaced.push({ id: String(ei), minute: `${e.time.elapsed}${e.time.extra ? `+${e.time.extra}` : ""}'`, what: `${e.type} (${e.detail})${who}, ${e.team.name}` });
      }
      moments.push(m);
    }
    // own goals are the easiest thing to get backwards: if the tally disagrees with the fixture, flip them
    const tally = (t: Team) => moments.filter((x) => (x.type === "goal" || (x.type === "penalty_kick" && x.outcome === "Goal")) && x.team === t).length;
    if ((tally("home") !== api.goals.home || tally("away") !== api.goals.away) && moments.some((x) => x.ownGoal)) {
      for (const x of moments) if (x.ownGoal && x.team) x.team = x.team === "home" ? "away" : "home";
      if (tally("home") !== api.goals.home || tally("away") !== api.goals.away) for (const x of moments) if (x.ownGoal && x.team) x.team = x.team === "home" ? "away" : "home";
    }
  }

  // --- the shootout: API order is the truth, Gemini's kicks give the times, paired in order
  const gemKicks = g.moments.filter((m) => m.type === "shootout_kick").sort((a, b) => a.videoT - b.videoT);
  const kicks: { team: Team | null; player: number | null; outcome: string; gm: GeminiMoment | null; source: Moment["source"] }[] = api
    ? apiKicks.map((e, i) => {
      const team = sideOfTeam(e.team.id);
      const gm = gemKicks.length === apiKicks.length ? gemKicks[i] : gemKicks.find((k) => !used.has(k) && (!k.team || k.team === team)) ?? null;
      if (gm) used.add(gm);
      return { team, player: playerFor(e.player.name, team, e.player.id), outcome: /missed/i.test(e.detail) ? (gm?.outcome === "saved" ? "Saved" : gm?.outcome === "missed" ? "Off T" : "Missed") : "Goal", gm, source: "api_football" as const };
    })
    : [];
  if (!api) for (const k of gemKicks) if (k.confidence >= KEEP_UNVERIFIED && k.team) { used.add(k); kicks.push({ team: k.team, player: playerFor(k.player, k.team), outcome: OUTCOME[k.outcome ?? "scored"], gm: k, source: "gemini" }); }
  let kickClock = 7200;
  kicks.forEach((k, i) => {
    const shown = k.gm ? at(k.gm.videoT) : null;
    kickClock = Math.max(kickClock + 0.5, shown?.period === 5 ? shown.clock : kickClock + 1);
    const m = base("shootout_kick", 5, kickClock, k.team, k.source);
    m.player = k.player; m.outcome = k.outcome; m.kickIndex = i + 1;
    if (k.gm) withGemini(m, k.gm);
    moments.push(m);
  });

  // --- what only the pictures show
  const visual = new Set<GeminiMoment["type"]>(["offside", "big_chance", "big_save", "var_check", "disallowed_goal"]);
  const penaltiesTaken = moments.filter((m) => m.type === "penalty_kick");
  for (const gm of g.moments) {
    if (used.has(gm) || gm.type === "shootout_kick") continue;
    const unverified = !api;
    let keep = unverified ? gm.confidence >= KEEP_UNVERIFIED : visual.has(gm.type) && gm.confidence >= KEEP_VISUAL;
    const c = gemClock(gm) ?? { period: at(gm.videoT).period, clock: at(gm.videoT).clock };
    // a penalty award is only kept when a penalty really was taken soon after
    if (!unverified && gm.type === "penalty_awarded") keep = gm.confidence >= KEEP_VISUAL && penaltiesTaken.some((p) => p.period === c.period && p.minute * 60 + p.second - c.clock >= -30 && p.minute * 60 + p.second - c.clock <= 300);
    // a disallowed goal the API already reported as a VAR decision is not a second moment
    if (!unverified && gm.type === "disallowed_goal" && moments.some((m) => m.type === "var_check" && m.outcome === "Overturned" && Math.abs(m.minute * 60 + m.second - c.clock) < 180)) keep = false;
    if (!keep) continue;
    const type = GEM_TO_TYPE[gm.type];
    const m = base(type, c.period, c.clock, gm.team ?? null, "gemini");
    m.player = playerFor(gm.player, gm.team ?? null);
    if (gm.type === "yellow_card" || gm.type === "red_card") { m.card = gm.type === "yellow_card" ? "yellow" : "red"; m.concept = m.card === "yellow" ? "yellow_card" : "red_card"; }
    if (gm.type === "disallowed_goal") m.outcome = "Overturned";
    if (gm.type === "penalty_kick") m.outcome = OUTCOME[gm.outcome ?? "scored"];
    if (gm.type === "big_save") m.outcome = "Saved";
    if (gm.type === "big_chance") m.outcome = "Off T";
    used.add(gm);
    withGemini(m, gm);
    moments.push(m);
  }

  // --- extra time starts: a moment of its own, like the featured final
  if (periodOffset["3"] < UNREACHED) {
    const m = base("extra_time", 3, PERIOD_START[3], null, api ? "api_football" : "gemini");
    const shown = onScreen(3, PERIOD_START[3], PERIOD_START[3] + 120);
    if (shown) place(m, shown.videoT, 0);
    moments.push(m);
  }

  moments.sort((a, b) => a.matchT - b.matchT || (a.videoT ?? 1e9) - (b.videoT ?? 1e9));
  const ids = new Set<string>();
  for (const m of moments) {
    let id = `${m.type}-${m.period}-${String(m.minute).padStart(3, "0")}${String(m.second).padStart(2, "0")}`;
    while (ids.has(id)) id += "b";
    ids.add(id); m.id = id;
  }
  const stats = api?.stats.length ? Object.fromEntries(api.stats.map((s) => [sideOfTeam(s.team.id), Object.fromEntries(s.statistics.filter((x) => x.value != null).map((x) => [x.type, x.value as string | number]))]).filter(([t]) => t)) as MatchBundle["stats"] : undefined;
  return { moments, players, segments, shapes, periodOffset, stats, clockKnown, unplaced };
}

const POS: Record<string, string> = { G: "Goalkeeper", D: "Defender", M: "Midfielder", F: "Forward" };
const pos = (p: NonNullable<GeminiMoment["positions"]>): Moment["positions"] => {
  const xy = (v?: { x: number; y: number }): XY | undefined => (v && Number.isFinite(v.x) && Number.isFinite(v.y) ? [Math.max(0, Math.min(120, v.x)), Math.max(0, Math.min(80, v.y))] : undefined);
  return JSON.parse(JSON.stringify({ attacker: xy(p.attacker), lastDefender: xy(p.lastDefender), ball: xy(p.ball) }));
};
/** API-Football grid "row:col" (row 1 = keeper) -> a spot on a pitch attacking left to right. */
function gridSpot(grid: string | null, xi: AfLineup["startXI"]): XY {
  const [r, c] = (grid ?? "").split(":").map(Number);
  if (!r || !c) return [50, 40];
  const rows = Math.max(...xi.map((x) => Number((x.player.grid ?? "1:1").split(":")[0]) || 1));
  const inRow = xi.filter((x) => Number((x.player.grid ?? "").split(":")[0]) === r).length;
  const x = r === 1 ? 6 : 22 + ((r - 2) / Math.max(1, rows - 2)) * 60;
  // API-Football numbers columns from the right of the team's own view; attacking left to right that is top of the drawing
  const y = (c / (inRow + 1)) * 80;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}
