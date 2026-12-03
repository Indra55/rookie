import { leaderboard } from "./fantasy";
import type { Match } from "./match";
import { moodAt, whyTemplate } from "./mood";
import { stakesAt } from "./stakes";
import { scoreLine } from "./state";
import type { MatchState, Prefs, Team } from "./types";

export const CHIPS = {
  en: ["Who's winning?", "Is this good for us?", "Why is everyone mad?", "Who should I watch?"],
  hi: ["Kaun jeet raha hai?", "Yeh humare liye accha hai?", "Sab gusse mein kyun hain?", "Kisko dekhun?"],
};

/** Deterministic answers for when Groq is unavailable. */
export function askFallback(mx: Match, q: string, s: MatchState, p: Prefs): string {
  const hi = p.lang === "hi", ql = q.toLowerCase();
  const st = stakesAt(mx, s, p.lang);
  if (/winning|jeet|score/.test(ql)) return `${scoreLine(mx, s)}. ${st.line}`;
  if (/good for us|accha|humare/.test(ql)) {
    if (p.team === "NEU") return hi ? "Aap neutral ho, toh har drama aapke liye accha hai. " + st.line : "You're neutral, so every twist is good for you. " + st.line;
    const lead = (s.score[p.team] - s.score[mx.other(p.team as Team)]);
    const verdict = lead > 0 ? (hi ? "Haan, abhi hum aage hain." : "Yes. We're ahead right now.") : lead < 0 ? (hi ? "Abhi nahi, hum peeche hain." : "Not right now. We're behind.") : (hi ? "Barabar hai, sab kuch abhi khula hai." : "It's level, so everything is still open.");
    return `${verdict} ${st.line}`;
  }
  if (/mad|angry|guss|naraz|furious/.test(ql)) return whyTemplate(mx, moodAt(mx, s, p.team).cause, p.team, p.lang);
  if (/watch|dekh/.test(ql)) {
    const top = leaderboard(mx, s.matchT).filter((x) => p.team === "NEU" || x.player.team === p.team)[0];
    return top ? (hi ? `${top.player.short} pe nazar rakho (${mx.teamName(top.player.team)}). Aaj sabse zyada asar unka hai.` : `Keep an eye on ${top.player.short} for ${mx.teamName(top.player.team)}. Nobody has had a bigger say today.`) : "";
  }
  return hi ? `Abhi mere notes tak pahunch nahi pa raha. Itna pata hai: ${scoreLine(mx, s)}. ${st.line}` : `I can't reach my notes right now. Here's what I know: ${scoreLine(mx, s)}. ${st.line}`;
}
