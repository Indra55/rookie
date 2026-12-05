import { FANTASY as F } from "@/config/fantasy_points";
import type { MatchBundle, PointEvent } from "./bundle";
import type { Match } from "./match";
import { isGoal } from "./state";
import type { Moment, Player, Team } from "./types";

export type Role = "GK" | "DEF" | "MID" | "FWD";
export function roleOf(position: string): Role {
  if (position === "Goalkeeper") return "GK";
  if (/Back|Defender/.test(position)) return "DEF";
  if (/Midfield/.test(position)) return "MID";
  return "FWD";
}
export type { PointEvent };

/** Featured match: every point from StatsBomb events, in order. The shootout does not count. */
export function statsbombLedger(b: Pick<MatchBundle, "events" | "players" | "moments">): PointEvent[] {
  const out: PointEvent[] = [];
  const byId = new Map(b.players.map((p) => [p.id, p]));
  const player = (id?: number | null) => (id == null ? undefined : byId.get(id));
  const add = (t: number, pl: number | undefined | null, pts: number, why: string) => { if (pl != null && pts) out.push({ t, pl, pts, why }); };
  const on = new Set(b.players.filter((p) => p.starter).map((p) => p.id));
  for (const id of on) add(0, id, F.startingXI, "In the starting XI");
  const role = (id: number) => roleOf(player(id)?.position ?? "");
  let lastPenWinner: number | null = null;
  const penWinners = b.moments.filter((m) => m.type === "penalty_awarded");
  for (const e of b.events) {
    if (e.p === 5) break;
    if (e.k === "Pass" && (e.keypass || e.assist)) add(e.t, e.pl, e.assist ? F.assist : F.chanceCreated, e.assist ? "Assist" : "Chance created");
    else if (e.k === "Shot") {
      const onTarget = e.out === "Goal" || e.out === "Saved" || e.out === "Saved to Post";
      if (onTarget) add(e.t, e.pl, F.shotOnTarget, "Shot on target");
      if (e.out === "Goal") {
        add(e.t, e.pl, F.goal[role(e.pl!)], "Goal");
        if (e.pen) {
          lastPenWinner = [...penWinners].reverse().find((m) => m.matchT <= e.t)?.player ?? null;
          if (lastPenWinner !== e.pl) add(e.t, lastPenWinner, F.assist, "Won the penalty");
        }
        for (const id of on) if (player(id)?.team !== e.team && ["GK", "DEF"].includes(role(id))) add(e.t, id, F.goalConceded, "Goal conceded");
      } else if (e.out === "Saved") {
        const gk = b.players.find((p) => p.team !== e.team && on.has(p.id) && p.position === "Goalkeeper");
        add(e.t, gk?.id, e.pen ? F.penaltySave : F.save, e.pen ? "Penalty save" : "Save");
      }
      if (e.pen && e.out !== "Goal") add(e.t, e.pl, F.penaltyMiss, "Penalty miss");
    } else if (e.k === "Duel" && e.won) add(e.t, e.pl, F.tackleWon, "Tackle won");
    else if (e.k === "Interception" && e.won) add(e.t, e.pl, F.interceptionWon, "Interception");
    else if (e.card) add(e.t, e.pl, e.card === "Yellow Card" ? F.yellow : F.red, e.card);
    else if (e.k === "Substitution") { if (e.pl != null) on.delete(e.pl); if (e.on != null && byId.has(e.on)) { on.add(e.on); add(e.t, e.on, F.substitute, "Came on"); } }
  }
  return out;
}

/**
 * Any match: points from generic events only (goal, assist, card, own goal, penalty missed, save when the video
 * shows one). Coarser than the featured ledger: no passes, tackles or shots on target.
 */
export function genericLedger(moments: Moment[], players: Player[]): PointEvent[] {
  const out: PointEvent[] = [];
  const known = new Map(players.filter((p) => p.id > 0).map((p) => [p.id, p]));
  if (!known.size) return out;
  const add = (t: number, pl: number | undefined | null, pts: number, why: string) => { if (pl != null && known.has(pl) && pts) out.push({ t, pl, pts, why }); };
  const role = (id: number) => roleOf(known.get(id)?.position ?? "");
  const on = new Set(players.filter((p) => p.starter && p.id > 0).map((p) => p.id));
  for (const id of on) add(0, id, F.startingXI, "In the starting XI");
  const keeper = (t: Team) => [...on].find((id) => known.get(id)?.team === t && role(id) === "GK");
  for (const m of moments) {
    if (m.period === 5) continue;
    if (m.type === "substitution") { if (m.player != null) on.delete(m.player); if (m.on != null && known.has(m.on)) { on.add(m.on); add(m.matchT, m.on, F.substitute, "Came on"); } continue; }
    if (isGoal(m) && m.team) {
      if (m.ownGoal) add(m.matchT, m.player, F.ownGoal, "Own goal");
      else {
        add(m.matchT, m.player, F.goal[role(m.player ?? 0)], "Goal");
        add(m.matchT, m.assist, F.assist, "Assist");
      }
      const conceded = m.team === "home" ? "away" : "home";
      for (const id of on) if (known.get(id)?.team === conceded && ["GK", "DEF"].includes(role(id))) add(m.matchT, id, F.goalConceded, "Goal conceded");
    } else if (m.type === "penalty_kick") {
      add(m.matchT, m.player, F.penaltyMiss, "Penalty miss");
      if (m.outcome === "Saved" && m.team) add(m.matchT, keeper(m.team === "home" ? "away" : "home"), F.penaltySave, "Penalty save");
    } else if (m.type === "card") add(m.matchT, m.player, m.card === "yellow" ? F.yellow : F.red, m.card === "yellow" ? "Yellow Card" : "Red Card");
    else if (m.type === "big_save" && m.team) add(m.matchT, keeper(m.team === "home" ? "away" : "home"), F.save, "Save");
  }
  return out;
}

export function leaderboard(mx: Match, matchT: number) {
  const total = new Map<number, number>();
  for (const p of mx.b.points) if (p.t <= matchT) total.set(p.pl, (total.get(p.pl) ?? 0) + p.pts);
  return [...total].filter(([id]) => mx.player(id)).map(([id, pts]) => ({ player: mx.player(id)!, pts })).sort((a, b) => b.pts - a.pts || a.player.number - b.player.number);
}

/** The points a moment is worth, biggest first. */
export function lens(mx: Match, m: Moment): { pl: number; pts: number; why: string }[] {
  if (m.period === 5 || m.type === "var_check") return [];
  const sum = new Map<number, { pts: number; why: string[] }>();
  // the 108th minute goal is revealed a few seconds after the ball crosses the line, so allow a small window
  const span = m.type === "goal" ? 12 : 3.5;
  for (const p of mx.b.points) {
    if (p.t > m.matchT + 0.5 || p.t < m.matchT - span || p.why === "Goal conceded") continue;
    if (!relevant(m, p)) continue;
    const s = sum.get(p.pl) ?? { pts: 0, why: [] };
    s.pts += p.pts; s.why.push(p.why); sum.set(p.pl, s);
  }
  return [...sum].map(([pl, s]) => ({ pl, pts: s.pts, why: s.why.join(" + ") })).sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts));
}

function relevant(m: Moment, p: PointEvent): boolean {
  switch (m.type) {
    case "goal": return p.why === "Assist" || (p.pl === m.player && ["Goal", "Shot on target", "Own goal"].includes(p.why));
    case "penalty_kick": return p.why === "Won the penalty" || (p.pl === m.player && p.why !== "Assist") || p.why === "Penalty save";
    case "big_save": return p.why === "Save" || (p.pl === m.player && p.why === "Shot on target") || p.why === "Chance created";
    case "big_chance": return p.why === "Chance created";
    case "card": return p.pl === m.player && /Card|Yellow/.test(p.why);
    case "substitution": return p.pl === m.on && p.why === "Came on";
    default: return false;
  }
}

export interface PlayerStats { goals: number; shots: number; onTarget: number; passes: number; passesOk: number; chances: number; tackles: number; interceptions: number; saves: number }
/** Per-player stats from StatsBomb events. Null when the match has none (indexed matches). */
export function statsAt(mx: Match, id: number, matchT: number): PlayerStats | null {
  if (!mx.b.events.length) return null;
  const s: PlayerStats = { goals: 0, shots: 0, onTarget: 0, passes: 0, passesOk: 0, chances: 0, tackles: 0, interceptions: 0, saves: 0 };
  const me = mx.player(id);
  for (const e of mx.b.events) {
    if (e.t > matchT || e.p === 5) break;
    if (e.k === "Shot" && me?.position === "Goalkeeper" && e.team !== me.team && e.out === "Saved") s.saves++;
    if (e.pl !== id) continue;
    if (e.k === "Pass") { s.passes++; if (e.ok) s.passesOk++; if (e.keypass || e.assist) s.chances++; }
    else if (e.k === "Shot") { s.shots++; if (e.out === "Goal") s.goals++; if (e.out === "Goal" || e.out === "Saved") s.onTarget++; }
    else if (e.k === "Duel" && e.won) s.tackles++;
    else if (e.k === "Interception" && e.won) s.interceptions++;
  }
  return s;
}

export type Badge = { id: "yellow" | "red" | "scored" | "on"; label: string };
export function badges(id: number, past: Moment[], now: number): Badge[] {
  const out: Badge[] = [];
  const g = past.filter((m) => isGoal(m) && !m.ownGoal && m.player === id).length;
  if (g) out.push({ id: "scored", label: g > 1 ? `Scored ${g} today` : "Scored today" });
  const cards = past.filter((m) => m.type === "card" && m.player === id);
  if (cards.some((c) => c.card !== "yellow")) out.push({ id: "red", label: "Sent off" });
  else if (cards.length) out.push({ id: "yellow", label: "On a yellow. One more and he's off" });
  if (past.some((m) => m.type === "substitution" && m.on === id && now - m.matchT < 900)) out.push({ id: "on", label: "Just came on" });
  return out;
}
