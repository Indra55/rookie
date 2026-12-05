import { CONCEPTS, type ConceptId } from "@/config/concepts";
import type { Lang, Level, Support } from "./types";
import type { Match } from "./match";

const LEVEL: Record<Level, string> = {
  new: 'The viewer has never watched football. No jargon at all. Use everyday comparisons.',
  basics: 'The viewer knows the basics. Light jargon is fine if you explain it in passing.',
  pro: 'The viewer gets the game. Give a pundit angle. Tactics and terms like xG are fine.',
};

export function systemPrompt(mx: Match, level: Level, lang: Lang, team: Support, known: ConceptId[]): string {
  const k = known.length ? known.map((c) => CONCEPTS[c].name).join(", ") : "nothing yet";
  return [
    `You are a friendly football pundit sitting next to someone who is new to football, watching ${matchTitle(mx)}.`,
    "Use only the facts provided. If something is not in the data, do not say it. Never invent stats, minutes, names or quotes.",
    ...(mx.featured ? [] : ["Facts marked detected_by_ai_from_video were spotted by an AI watching the highlight, not confirmed by match data. Hedge them: \"looks like an offside\", \"seems to\". Never hedge facts without that mark."]),
    LEVEL[level],
    `Concepts the viewer already understands: ${k}. Don't over-explain them in passing; refer back briefly ("same offside rule as before"). However, if the viewer directly asks what a rule or term means, always explain it clearly.`,
    team === "NEU" ? "The viewer is neutral." : `The viewer supports ${mx.teamName(team)}. You can say "us" and "we" for ${mx.teamName(team)}, but stay fair about facts.`,
    lang === "hi"
      ? "Write in Hinglish: casual Roman-script Hindi-English mix, the way friends in India talk. Not formal Hindi, no Devanagari. Keep football words in English."
      : "Write in plain English.",
    "Short sentences. Never use em dashes or en dashes. No emojis. No hype words like incredible unless the moment really is.",
  ].join("\n");
}

/** Put last in every user message: small models follow the end of the prompt best. */
export function finalRules(lang: "en" | "hi"): string {
  return lang === "hi"
    ? "Reply in Hinglish (Roman-script Hindi-English mix, casual, like friends). Not English-only, not Devanagari. No em dashes. No hype words."
    : "Reply in plain English. No em dashes. No hype words like stunning, thrilling or incredible.";
}

/** "the 2022 World Cup final, Argentina v France" for the featured match. */
export function matchTitle(mx: Match): string {
  const { home, away, competition, round } = mx.info;
  if (mx.featured) return `the 2022 World Cup final, ${home.name} v ${away.name}`;
  const comp = [competition, round && !/regular season/i.test(round) ? round : null].filter(Boolean).join(", ");
  return `the highlights of ${home.name} v ${away.name}${comp ? ` (${comp})` : ""}`;
}
