import { CONCEPT_IDS, type ConceptId } from "@/config/concepts";
import { clockLabel, periodName } from "./clock";
import { leaderboard } from "./fantasy";
import type { Match } from "./match";
import { facts, headline } from "./moments";
import { moodAt, MOOD_LABEL } from "./mood";
import { stakesAt } from "./stakes";
import { scoreLine } from "./state";
import { momentumAt, momentumLabel } from "./tension";
import type { Lang, Level, MatchState, Prefs, Support } from "./types";

export function parsePrefs(b: Record<string, unknown>): Prefs & { known: ConceptId[] } {
  const level: Level = (["new", "basics", "pro"] as const).includes(b.level as Level) ? (b.level as Level) : "new";
  const lang: Lang = b.lang === "hi" ? "hi" : "en";
  const team: Support = b.team === "home" || b.team === "away" ? b.team : "NEU";
  const known = Array.isArray(b.known) ? (b.known as string[]).filter((k): k is ConceptId => (CONCEPT_IDS as string[]).includes(k)) : [];
  return { level, lang, team, known };
}

/** Everything Ask is allowed to know, as plain text. */
export function matchContext(mx: Match, s: MatchState, prefs: Prefs) {
  const stakes = stakesAt(mx, s, "en");
  const mood = moodAt(mx, s, prefs.team);
  const ml = mx.minuteOf;
  const recent = s.past.slice(-5).map((m) => `${ml(m)} ${headline(mx, m)}: ${JSON.stringify(facts(mx, m))}`);
  const scorers = s.goals.map((g) => `${mx.short(g.player)} (${mx.teamName(g.team)}, ${ml(g)}${g.type === "penalty_kick" ? ", penalty" : ""}${g.ownGoal ? ", own goal" : ""})`);
  const booked = s.cards.map((c) => `${mx.short(c.player)} (${mx.teamName(c.team)}${c.card === "yellow" ? "" : ", red"})`);
  const top = leaderboard(mx, s.matchT).slice(0, 3).map((x) => `${x.player.short} ${x.pts}`);
  const starters = (t: "home" | "away") => mx.players.filter((p) => p.team === t && p.starter && p.id > 0);
  const lineups = (["home", "away"] as const).filter((t) => starters(t).length).map((t) => `${mx.teamName(t)}: ${starters(t).map((p) => `${p.short} (${p.position})`).join(", ")}`);
  return [
    `Match: ${mx.teamName("home")} v ${mx.teamName("away")}${mx.info.competition ? `, ${mx.info.competition}` : ""}${mx.info.round ? `, ${mx.info.round}` : ""}.`,
    `Now: ${mx.clockKnown ? `${periodName(s.period)}, clock ${clockLabel(s.period, s.clock)}` : "the match clock isn't shown in this video"}. Score: ${scoreLine(mx, s)}.${s.finished ? " The match is over." : ""}`,
    `What is at stake: ${stakes.line}`,
    `Who is on top in the last 10 minutes${mx.b.series.momentumBasis === "moments" ? " (based on key moments only)" : ""}: ${momentumLabel(mx, momentumAt(mx, s.matchT), "en")}.`,
    `Mood for the viewer: ${MOOD_LABEL[mood.mood].en} (${mood.intensity.toFixed(1)}).${mood.cause ? ` Main reason: ${headline(mx, mood.cause)} (${ml(mood.cause)}).` : ""}`,
    `Goals so far: ${scorers.join(", ") || "none"}.`,
    `Cards so far: ${booked.join(", ") || "none"}.`,
    `Last moments:\n${recent.join("\n") || "none yet"}`,
    ...(top.length ? [`Top fantasy points (approx. Dream11): ${top.join(", ")}.`] : []),
    ...(lineups.length ? [`Starting lineups:\n${lineups.join("\n")}`] : []),
    ...(mx.info.verified ? [] : ["These events were detected by an AI watching the highlight and are not confirmed by match data. Say so if asked how sure you are."]),
    "Do not reveal anything that happens after the current clock. The viewer is watching it unfold.",
  ].join("\n");
}

export const momentOrNull = (mx: Match, id: unknown) => (typeof id === "string" ? mx.getMoment(id) ?? null : null);
