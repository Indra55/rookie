import { periodAt, PERIOD_START } from "./clock";
import type { Match } from "./match";
import type { MatchState, MatchTime, Moment, Team } from "./types";

export const isGoal = (m: Moment) => m.type === "goal" || (m.type === "penalty_kick" && m.outcome === "Goal");

/** Everything that is true at a match second. Pure, so a seek can never leave stale state behind. */
export function stateAt(mx: Match, now: Pick<MatchTime, "matchT" | "period" | "clock"> & { videoT?: number }): MatchState {
  const past = mx.moments.filter((m) =>
    now.videoT != null && m.videoT != null ? m.videoT <= now.videoT : m.matchT <= now.matchT
  );
  const score: Record<Team, number> = { home: 0, away: 0 }, pens: Record<Team, number> = { home: 0, away: 0 };
  const goals = past.filter(isGoal);
  for (const g of goals) if (g.team) score[g.team]++;
  const kicks = past.filter((m) => m.type === "shootout_kick" && m.team).map((m) => ({ team: m.team!, player: m.player ?? -1, scored: m.outcome === "Goal" }));
  for (const k of kicks) if (k.scored) pens[k.team]++;
  return {
    matchT: now.matchT, period: now.period, clock: now.clock, score, pens, kicks, goals,
    cards: past.filter((m) => m.type === "card"), subs: past.filter((m) => m.type === "substitution"),
    past, last: past.at(-1) ?? null, finished: shootoutOver(kicks),
  };
}

/** State at a match second, working out the period and clock from it. */
export function stateFromMatchT(mx: Match, matchT: number): MatchState {
  const period = periodAt(mx, matchT);
  return stateAt(mx, { matchT, period, clock: Math.max(PERIOD_START[period], matchT - mx.off(period)) });
}

export function shootoutOver(kicks: { team: Team; scored: boolean }[]): boolean {
  if (!kicks.length) return false;
  const n = (t: Team) => kicks.filter((k) => k.team === t);
  const a = n("home"), f = n("away");
  const sa = a.filter((k) => k.scored).length, sf = f.filter((k) => k.scored).length;
  if (a.length <= 5 && f.length <= 5) return sa > sf + (5 - f.length) || sf > sa + (5 - a.length);
  return a.length === f.length && sa !== sf;
}

export const scoreLine = (mx: Match, s: MatchState) =>
  `${mx.teamName("home")} ${s.score.home}-${s.score.away} ${mx.teamName("away")}` + (s.kicks.length ? ` (pens ${s.pens.home}-${s.pens.away})` : "");
