import { CONCEPT_IDS, type ConceptId } from "@/config/concepts";
import { clockLabel, periodName } from "./clock";
import { leaderboard } from "./fantasy";
import type { Match } from "./match";
import { cardWhy, headline } from "./moments";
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
  // only a plausible first name reaches a prompt: letters (any script), spaces and . ' -
  const raw = typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ") : "";
  const name = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,39}$/u.test(raw) ? raw : undefined;
  return { level, lang, team, known, name };
}

/** Everything Ask is allowed to know, as plain text. */
export function matchContext(mx: Match, s: MatchState, prefs: Prefs) {
  const stakes = stakesAt(mx, s, "en");
  const mood = moodAt(mx, s, prefs.team);
  const ml = mx.minuteOf;
  // every moment so far, one compact line each, tagged so an answer can point the viewer back to it
  const timeline = s.past.filter((m) => m.type !== "added_time").map((m) => `[#${m.id}] ${ml(m) || "?"} ${headline(mx, m)}${momentDetail(mx, m)}${m.videoT != null ? "" : " (not shown in the highlight)"}`);
  const scorers = s.goals.map((g) => `${mx.short(g.player)} (${mx.teamName(g.team)}, ${ml(g)}${g.type === "penalty_kick" ? ", penalty" : ""}${g.ownGoal ? ", own goal" : ""})`);
  const booked = s.cards.map((c) => `${mx.short(c.player)} (${mx.teamName(c.team)}${c.card === "yellow" ? "" : ", red"})`);
  const top = leaderboard(mx, s.matchT).slice(0, 3).map((x) => `${x.player.short} ${x.pts}`);
  const starters = (t: "home" | "away") => mx.players.filter((p) => p.team === t && p.starter && p.id > 0);
  const lineups = (["home", "away"] as const).filter((t) => starters(t).length).map((t) => `${mx.teamName(t)}: ${starters(t).map((p) => `${p.name} #${p.number} (${p.position})`).join(", ")}`);
  return [
    `Match: ${mx.teamName("home")} (home) v ${mx.teamName("away")} (away)${mx.info.competition ? `, ${mx.info.competition}` : ""}${mx.info.round ? `, ${mx.info.round}` : ""}${mx.info.date ? `, played on ${mx.info.date}` : ""}.`,
    ...(mx.info.venue ? [`Stadium: ${mx.info.venue.name}${mx.info.venue.city ? `, ${mx.info.venue.city}` : ""}.`] : []),
    ...(mx.info.referee ? [`Referee: ${mx.info.referee}.`] : []),
    `Now: ${mx.clockKnown ? `${periodName(s.period)}, clock ${clockLabel(s.period, s.clock)}` : "the match clock isn't shown in this video"}. Score: ${scoreLine(mx, s)}.${s.finished ? " The match is over." : ""}`,
    `What is at stake: ${stakes.line}`,
    `Who is on top in the last 10 minutes${mx.b.series.momentumBasis === "moments" ? " (based on key moments only)" : ""}: ${momentumLabel(mx, momentumAt(mx, s.matchT), "en")}.`,
    `Mood for the viewer: ${MOOD_LABEL[mood.mood].en} (${mood.intensity.toFixed(1)}).${mood.cause ? ` Main reason: ${headline(mx, mood.cause)} (${ml(mood.cause)}).` : ""}`,
    `Goals so far: ${scorers.join(", ") || "none"}.`,
    `Cards so far: ${booked.join(", ") || "none"}.`,
    `Everything so far, oldest first. The [#id] tags let you point the viewer to a moment:\n${timeline.join("\n") || "nothing yet"}`,
    ...(top.length ? [`Top fantasy points (approx. Dream11): ${top.join(", ")}.`] : []),
    ...(lineups.length ? [`Starting lineups:\n${lineups.join("\n")}`] : []),
    ...(mx.info.verified ? [] : ["These events were detected by an AI watching the highlight and are not confirmed by match data. Say so if asked how sure you are."]),
    "Do not reveal anything that happens after the current clock. The viewer is watching it unfold.",
  ].join("\n");
}

export const momentOrNull = (mx: Match, id: unknown) => (typeof id === "string" ? mx.getMoment(id) ?? null : null);

/** The facts that matter about one moment, as a short clause: who set it up, why the card, what the video showed. */
function momentDetail(mx: Match, m: import("./types").Moment): string {
  const bits: string[] = [];
  if (m.team) bits.push(mx.teamName(m.team));
  if (m.assist != null) bits.push(`assist ${mx.short(m.assist)}`);
  if (m.fouledBy != null) bits.push(`foul by ${mx.short(m.fouledBy)}`);
  if (m.on != null) bits.push(`${mx.short(m.on)} came on`);
  if (m.type === "card") { const w = cardWhy(m.reason, "en") ?? m.reason; if (w) bits.push(`shown ${w.startsWith("for") ? w : `for ${w.toLowerCase()}`}`); else bits.push("reason not recorded"); }
  if (m.type === "substitution" && m.reason) bits.push(m.reason.toLowerCase());
  if (m.outcome && !["Goal"].includes(m.outcome)) bits.push(`outcome ${m.outcome === "Off T" ? "off target" : m.outcome.toLowerCase()}`);
  if (m.xg != null) bits.push(`xG ${m.xg.toFixed(2)}`);
  if (m.chain?.length) bits.push(`${m.chain.length} passes in the move`);
  if (m.note && m.type === "var_check") bits.push(m.note);
  if (m.desc) bits.push(`video shows: ${m.desc}${m.source === "gemini" ? " (AI-detected)" : ""}`);
  return bits.length ? `. ${bits.join("; ")}` : "";
}
