import { CONCEPTS, type ConceptId } from "@/config/concepts";
import { leaderboard } from "./fantasy";
import { headline, lines } from "./moments";
import type { Match } from "./match";
import { moodAt, whyTemplate } from "./mood";
import { stakesAt } from "./stakes";
import { scoreLine } from "./state";
import type { Lang, MatchState, Moment, Prefs, Support, Team } from "./types";

export const CHIPS = {
  en: ["Who's winning?", "Is this good for us?", "Why is everyone mad?", "Who should I watch?"],
  hi: ["Kaun jeet raha hai?", "Yeh humare liye accha hai?", "Sab gusse mein kyun hain?", "Kisko dekhun?"],
};

/**
 * Suggested questions that follow the match: the latest moment gets two of its own, then the evergreen ones.
 * New fans don't know what to ask, so the chips do the asking.
 */
export function chipsFor(mx: Match, last: Moment | null, lang: Lang, team?: Support): string[] {
  const hi = lang === "hi", who = last?.player != null ? mx.short(last.player) : null;
  const own: string[] = [];
  if (last) switch (last.type) {
    case "goal": case "penalty_kick":
      if (who) own.push(hi ? `${who} kaun hai?` : `Who is ${who}?`);
      own.push(hi ? "Yeh goal kaise bana?" : "How did that goal happen?"); break;
    case "card": own.push(hi ? "Card kyun mila?" : `Why was ${who ?? "he"} booked?`, hi ? "Do yellow ka matlab?" : "What happens after two yellows?"); break;
    case "offside": own.push(hi ? "Offside kya hota hai?" : "What is offside, simply?"); break;
    case "var_check": own.push(hi ? "VAR kya hai?" : "What does VAR check?"); break;
    case "big_chance": own.push(hi ? `${who ?? "Woh"} miss kaise hua?` : `How did ${who ?? "he"} miss?`); break;
    case "big_save": own.push(hi ? "Keeper ne kaise roka?" : "How did the keeper stop it?"); break;
    case "substitution": own.push(hi ? "Yeh change kyun?" : "Why make that change?"); break;
    case "penalty_awarded": own.push(hi ? "Penalty kyun mili?" : "Why was it a penalty?"); break;
    case "free_kick": own.push(hi ? "Free kick kya hota hai?" : "What is a free kick?", hi ? "Penalty kyun nahi mili?" : "Why isn't it a penalty?"); break;
  }
  const base = team === "NEU"
    ? CHIPS[lang].map((c, i) => (i === 1 ? (hi ? "Abhi kya daav pe hai?" : "What's at stake now?") : c))
    : CHIPS[lang];
  return [...own, ...base].filter((c, i, a) => a.indexOf(c) === i).slice(0, 4);
}

/** Deterministic answers for when Groq is unavailable. */
export function askFallback(mx: Match, q: string, s: MatchState, p: Prefs, about?: Moment): string {
  const hi = p.lang === "hi", ql = q.toLowerCase();
  if (about && /how|why|what happened|kaise|kyun|kya hua/.test(ql)) {
    const [what, angle] = lines(mx, about, p.level, p.lang);
    return `${what} ${angle} ${hi ? "Baaki detail mere data mein nahi, replay mein dekho." : "The finer detail isn't in my data, but the replay shows it."} [#${about.id}]`;
  }
  const st = stakesAt(mx, s, p.lang);
  if (/stadium|venue|ground|where.*(play|held)|kahan/.test(ql) && mx.info.venue) {
    const v = `${mx.info.venue.name}${mx.info.venue.city ? `, ${mx.info.venue.city}` : ""}`;
    return hi ? `Yeh match ${v} mein ho raha hai.` : `It's being played at ${v}.`;
  }
  if (/referee|\bref\b/.test(ql) && /who|kaun/.test(ql) && mx.info.referee) return hi ? `Referee ${mx.info.referee} hain.` : `The referee is ${mx.info.referee}.`;
  // "who is X?" about someone in this match: what we know for certain
  const named = mx.players.find((x) => x.id > 0 && [x.short, x.name, ...x.name.split(" ").filter((w) => w.length > 3)].some((n) => ql.includes(n.toLowerCase())));
  if (named && /who|kaun|tell me about|about/.test(ql)) {
    const did = s.past.filter((m) => m.player === named.id || m.assist === named.id).map((m) => headline(mx, m, p.lang).replace(/!$/, "")).slice(-2);
    const pos = named.position ? named.position.toLowerCase() : "player";
    return hi
      ? `${named.name} ${mx.teamName(named.team)} ke ${pos} hain${named.number ? `, number ${named.number}` : ""}.${did.length ? ` Aaj: ${did.join(", ")}.` : ""}`
      : `${named.name} is a ${pos} for ${mx.teamName(named.team)}${named.number ? `, wearing number ${named.number}` : ""}.${did.length ? ` Today so far: ${did.join(", ")}.` : ""} Tap his name on a card to see his season.`;
  }
  if (/free\s*kick|freekick|defensive wall|\bwall\b/.test(ql)) {
    return hi
      ? "Jab box ke bahar foul hota hai toh doosri team ko free kick milti hai, penalty nahi. Defenders ko ball se 9.15 metre door khada hona padta hai, aksar ek wall banake, aur kicker seedha goal pe shot ya box mein cross daal sakta hai."
      : "A free kick is awarded after a foul outside the penalty box (a foul inside the box would be a penalty). Opponents must stand at least 9.15 metres away, often forming a wall, while the taker can either shoot straight at goal or whip a cross in for teammates.";
  }
  const RULE_MATCH: [RegExp, ConceptId][] = [
    [/offside/, "offside"],
    [/penalty shootout|shootout/, "shootout"],
    [/\bpenalty\b/, "penalty"],
    [/\bvar\b|video ref/, "var"],
    [/\bxg\b|expected goal/, "big_chance"],
    [/yellow card|booking|booked/, "yellow_card"],
    [/red card|sent off/, "red_card"],
    [/handball/, "handball"],
    [/advantage/, "advantage"],
    [/added time|stoppage time|injury time/, "added_time"],
    [/extra time/, "extra_time"],
    [/substitution|\bsub\b/, "substitution"],
  ];
  for (const [rx, cid] of RULE_MATCH) {
    if (rx.test(ql) && /what|explain|mean|rule|kya|matlab|samjha|how|why|kyun/.test(ql)) {
      return CONCEPTS[cid][p.lang];
    }
  }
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
  return hi ? `Abhi bahut saare sawaal aa rahe hain, ek minute mein phir poochna. Tab tak: ${scoreLine(mx, s)}. ${st.line}` : `Lots of questions coming in, so ask me again in a minute. For now: ${scoreLine(mx, s)}. ${st.line}`;
}
