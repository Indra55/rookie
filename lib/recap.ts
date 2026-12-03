import type { Match } from "./match";
import { isGoal, stateFromMatchT } from "./state";
import type { Lang, MatchState } from "./types";

const FEATURED = {
  en: ["Argentina went 2-0 up through Messi's penalty and a flowing Di María goal.", "Mbappé scored twice in two minutes, then again in extra time after Messi, to make it 3-3.", "Argentina won the shootout 4-2 and are world champions."],
  hi: ["Messi ki penalty aur Di María ke shaandaar goal se Argentina 2-0 aage.", "Mbappé ne do minute mein do goal kiye, phir Messi ke baad extra time mein teesra, 3-3.", "Argentina ne shootout 4-2 se jeeta, world champion."],
};

export const finalState = (mx: Match): MatchState => stateFromMatchT(mx, 1e6);

/** "Argentina win 4-2 on penalties", "Liverpool win 2-1", "Spurs and Arsenal draw 1-1". */
export function resultLine(mx: Match, lang: Lang): string {
  const s = finalState(mx), hi = lang === "hi", n = mx.teamName;
  if (s.kicks.length) {
    const w = s.pens.home > s.pens.away ? "home" : "away", a = Math.max(s.pens.home, s.pens.away), b = Math.min(s.pens.home, s.pens.away);
    return hi ? `${n(w)} ne penalties ${a}-${b} se jeete` : `${n(w)} win ${a}-${b} on penalties`;
  }
  const { home: h, away: a } = s.score;
  if (h === a) return hi ? `${n("home")} aur ${n("away")} ${h}-${a} barabar` : `${n("home")} and ${n("away")} draw ${h}-${a}`;
  const w = h > a ? "home" : "away";
  return hi ? `${n(w)} ${Math.max(h, a)}-${Math.min(h, a)} se jeete` : `${n(w)} win ${Math.max(h, a)}-${Math.min(h, a)}`;
}

/** Three plain lines about the match. Used when Groq is not available. */
export function recapTemplate(mx: Match, lang: Lang): string[] {
  if (mx.featured) return FEATURED[lang];
  const s = finalState(mx), hi = lang === "hi", n = mx.teamName;
  const scorers = (t: "home" | "away") => mx.moments.filter((m) => isGoal(m) && m.team === t && m.period < 5)
    .map((g) => `${mx.short(g.player)}${g.ownGoal ? (hi ? " (own goal)" : " (own goal)") : ""} ${mx.minuteOf(g)}`.trimEnd());
  const side = (t: "home" | "away") => {
    const g = scorers(t);
    if (!g.length) return hi ? `${n(t)} goal nahi kar paaye.` : `${n(t)} didn't score.`;
    return hi ? `${n(t)} ke goals: ${g.join(", ")}.` : `${n(t)} scored through ${g.join(", ")}.`;
  };
  const end = s.kicks.length
    ? (hi ? `${s.score.home}-${s.score.away} ke baad shootout: ${resultLine(mx, lang)}.` : `It was ${s.score.home}-${s.score.away}, then a shootout: ${resultLine(mx, lang)}.`)
    : `${resultLine(mx, lang)}.`;
  return [side("home"), side("away"), end];
}

/** What the recap prompt is allowed to know. */
export function recapFacts(mx: Match): string {
  const s = finalState(mx);
  const goals = mx.moments.filter((m) => isGoal(m) && m.period < 5).map((g) => `${mx.minuteOf(g)} ${mx.short(g.player)} (${mx.code(g.team)}${g.type === "penalty_kick" ? ", penalty" : ""}${g.ownGoal ? ", own goal" : ""})`);
  const kicks = s.kicks.map((k) => `${mx.short(k.player)} ${k.scored ? "scored" : "missed"}`);
  const reds = s.cards.filter((c) => c.card !== "yellow").map((c) => `${mx.short(c.player)} (${mx.code(c.team)})`);
  if (mx.featured) return `Final: Argentina 3-3 France after extra time. Argentina won the shootout ${s.pens.home}-${s.pens.away}.\nGoals: ${goals.join("; ")}.\nShootout: ${kicks.join(", ")}.`;
  return [
    `Final: ${mx.teamName("home")} ${s.score.home}-${s.score.away} ${mx.teamName("away")}${s.period >= 3 ? " after extra time" : ""}.${s.kicks.length ? ` Shootout: ${resultLine(mx, "en")}.` : ""}`,
    `Goals: ${goals.join("; ") || "none"}.`,
    ...(kicks.length ? [`Shootout kicks: ${kicks.join(", ")}.`] : []),
    ...(reds.length ? [`Sent off: ${reds.join(", ")}.`] : []),
    ...(mx.info.verified ? [] : ["These events were detected by an AI watching the highlight. Keep the lines factual and modest."]),
  ].join("\n");
}
