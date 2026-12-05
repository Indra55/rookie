import type { Lang, MatchState, Moment, Support, Team } from "./types";
import type { Match } from "./match";
import { isGoal } from "./state";

export type MoodId = "calm" | "nervous" | "buzzing" | "euphoric" | "furious" | "gutted" | "tense";
export interface Mood { mood: MoodId; intensity: number; cause: Moment | null }

const FADE = 240; // seconds of match time before a moment stops driving the room
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Is this moment good (+1), bad (-1) or neither (0) for a team? */
export function swing(m: Moment, team: Team): number {
  if (!m.team) return 0;
  const mine = m.team === team ? 1 : -1;
  switch (m.type) {
    case "goal": case "penalty_awarded": return mine;
    case "var_check": return m.outcome === "Overturned" ? -mine : mine;
    case "penalty_kick": case "shootout_kick": return m.outcome === "Goal" ? mine : -mine;
    case "big_chance": return mine * 0.4;
    case "big_save": return -mine * 0.4;
    case "offside": return -mine * 0.3;
    case "card": return -mine * 0.4;
    default: return 0;
  }
}

/**
 * 0 early on, 1 at the very end. A match that went to extra time uses the scale the featured final
 * was tuned on (from the hour to 130 minutes); a 90-minute match ramps from 40 to 95 minutes.
 */
export function lateness(mx: Match, matchT: number): number {
  const et = mx.moments.some((m) => m.period >= 3) || mx.segments.some((x) => x.period >= 3);
  return et ? clamp((matchT - 3600) / 4200) : clamp((matchT - 2400) / 3300);
}

export function moodAt(mx: Match, s: MatchState, support: Support): Mood {
  const cause = [...s.past].reverse().find((m) => m.importance >= 2 && s.matchT - m.matchT < FADE) ?? null;
  const fresh = cause ? 1 - (s.matchT - cause.matchT) / FADE : 0;
  const diff = s.score.home - s.score.away;
  const late = lateness(mx, s.matchT);

  if (s.finished) {
    const winner: Team = s.pens.home > s.pens.away ? "home" : "away";
    return { mood: support === "NEU" || support === winner ? "euphoric" : "gutted", intensity: 1, cause: s.kicks.length ? s.last : cause };
  }
  if (support === "NEU") {
    if (cause && isGoal(cause)) return { mood: "buzzing", intensity: clamp(0.7 + 0.3 * fresh), cause };
    if (s.period >= 3 || (Math.abs(diff) <= 1 && late > 0.3)) return { mood: "tense", intensity: clamp(0.6 + 0.4 * late), cause };
    if (cause && cause.importance === 3) return { mood: "buzzing", intensity: 0.6 + 0.2 * fresh, cause };
    return { mood: "calm", intensity: clamp(0.25 + 0.25 * fresh), cause };
  }
  const lead = support === "home" ? diff : -diff;
  if (s.period === 5) {
    const p = s.pens[support] - s.pens[mx.other(support)];
    if (cause && swing(cause, support) > 0.5) return { mood: p > 0 ? "buzzing" : "tense", intensity: 0.9, cause };
    return { mood: p < 0 ? "nervous" : "tense", intensity: 1, cause };
  }
  if (cause && fresh > 0.25) {
    const v = swing(cause, support);
    if (isGoal(cause)) return { mood: v > 0 ? "euphoric" : "gutted", intensity: clamp(0.75 + 0.25 * late), cause };
    if (cause.type === "penalty_awarded") return { mood: v > 0 ? "buzzing" : "furious", intensity: 0.85, cause };
    if (cause.type === "var_check") return { mood: v > 0 ? "euphoric" : "furious", intensity: 0.9, cause };
    if (cause.type === "card" && cause.team === support) return { mood: "furious", intensity: 0.45 + 0.3 * late, cause };
    if (v > 0.3) return { mood: lead >= 0 ? "buzzing" : "nervous", intensity: 0.5 + 0.3 * late, cause };
    if (v < -0.3 && late > 0.2) return { mood: "nervous", intensity: 0.6 + 0.3 * late, cause };
  }
  if (lead >= 2) return { mood: "buzzing", intensity: 0.6, cause };
  if (lead === 1) return { mood: late > 0.4 ? "nervous" : "buzzing", intensity: 0.5 + 0.4 * late, cause };
  if (lead === 0) return { mood: late > 0.3 || s.period >= 3 ? "tense" : "calm", intensity: 0.3 + 0.6 * late, cause };
  return { mood: late > 0.5 ? "gutted" : "nervous", intensity: clamp(0.5 + 0.4 * late), cause };
}

export const MOOD_LABEL: Record<MoodId, Record<Lang, string>> = {
  calm: { en: "Calm", hi: "Shaant" }, nervous: { en: "Nervous", hi: "Tension mein" }, buzzing: { en: "Buzzing", hi: "Full josh" },
  euphoric: { en: "Euphoric", hi: "Pagalpan" }, furious: { en: "Furious", hi: "Gusse mein" }, gutted: { en: "Gutted", hi: "Dil toot gaya" },
  tense: { en: "Tense", hi: "Saans atki hui" },
};

/** Template "why" line. Used until Groq answers, and whenever it doesn't. */
export function whyTemplate(mx: Match, m: Moment | null, support: Support, lang: Lang): string {
  const hi = lang === "hi";
  if (!m) return hi ? "Abhi khel settle ho raha hai. Aaram se dekho." : "The game is settling down. Nothing to panic about yet.";
  const who = mx.short(m.player), t = mx.teamName(m.team);
  const us = support !== "NEU" && m.team ? (m.team === support ? (hi ? " Humare liye" : " for us") : (hi ? " Humare against" : " against us")) : "";
  const tail = us ? (hi ? `${us}.` : "") : "";
  switch (m.type) {
    case "goal": return hi ? `${who} ne goal maara.${tail}` : `${who} just scored${us}.`;
    case "penalty_awarded": return hi ? `${t} ko penalty mili. Goal ka bada mauka.` : `${t} got a penalty. That is a huge chance to score.`;
    case "penalty_kick": return m.outcome === "Goal" ? (hi ? `${who} ne penalty daal di.` : `${who} scored the penalty.`) : (hi ? `${who} ki penalty miss.` : `${who} missed the penalty.`);
    case "shootout_kick": return m.outcome === "Goal" ? (hi ? `${who} ne shootout mein score kiya.` : `${who} scored in the shootout.`) : (hi ? `${who} shootout mein miss kar gaya.` : `${who} failed to score in the shootout.`);
    case "card": return m.card === "yellow"
      ? (hi ? `${who} ko yellow card. Ek aur aur woh bahar.` : `${who} got a yellow card. One more and he is off.`)
      : (hi ? `${who} ko red card. ${t} ab ek player kam.` : `${who} was sent off. ${t} are down a player.`);
    case "big_save": return hi ? `Keeper ne ${who} ka shot rok diya.` : `The keeper just stopped ${who}.`;
    case "big_chance": return hi ? `${who} ka chance tha, goal nahi hua.` : `${who} had a chance and it didn't go in.`;
    case "offside": return hi ? `${t} ka attack offside se ruk gaya.` : `${t}'s attack was stopped for offside.`;
    case "var_check": return m.outcome === "Overturned"
      ? (hi ? "VAR ne goal cancel kar diya." : "VAR took the goal away.")
      : m.note && !/offside/i.test(m.note) ? (hi ? "Video referee ne decision check kiya." : "The video referees checked the call.")
      : (hi ? "Sabko laga offside hai, par ref ne goal de diya." : "People thought it was offside, but the ref gave the goal.");
    case "extra_time": return hi ? "90 minute barabar. Ab 30 minute aur." : "Level after 90 minutes, so there are 30 more to play.";
    default: return hi ? "Chhoti si baat, par khel chal raha hai." : "A small moment. The game rolls on.";
  }
}
