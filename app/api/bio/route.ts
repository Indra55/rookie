import { MODELS } from "@/config/models";
import { numbersOk, sentence } from "@/lib/groq";
import { loadMatch } from "@/lib/load";
import { clean } from "@/lib/scenes";
import { store } from "@/lib/store";

/**
 * One short line about a player, for indexed matches (the featured final has hand-written bios).
 * Generated the first time someone opens the card, then cached for good. Only the facts we hold:
 * name, team, position, shirt number, competition. No trivia the model might have made up.
 */
export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const lang = body.lang === "hi" ? "hi" : "en";
  const mx = await loadMatch(body.bundleId);
  const p = mx?.player(Number(body.playerId));
  if (!mx || !p || p.id <= 0) return Response.json({ bio: null });
  const key = `bio:${mx.id}:${p.id}:${lang}`;
  const hit = await store.get<string>(key);
  if (hit) return Response.json({ bio: hit, source: "cache" });
  const role = p.position ? p.position.toLowerCase() : "player";
  const facts = { name: p.name, team: mx.teamName(p.team), position: p.position || undefined, shirt_number: p.number || undefined, competition: mx.info.competition, starter: p.starter };
  const fallback = lang === "hi"
    ? `${p.name} ${mx.teamName(p.team)} ke ${role} hain${p.number ? `, number ${p.number}` : ""}.`
    : `${p.name} plays as a ${role} for ${mx.teamName(p.team)}${p.number ? `, wearing number ${p.number}` : ""}.`;
  const r = await sentence({
    models: MODELS.line, budget: "line", maxTokens: 200,
    messages: [
      { role: "system", content: "You write one short, friendly line introducing a football player to someone new to the sport. Use only the facts given. No career history, no records, no trivia, nothing that isn't in the facts. No em dashes." },
      { role: "user", content: `Facts: ${JSON.stringify(facts)}\nOne sentence, at most 20 words.${lang === "hi" ? " Write in Hinglish (Roman-script Hindi-English mix, casual)." : " Plain English."}` },
    ],
  });
  const bio = r && numbersOk(r, JSON.stringify(facts)) ? clean(r) : null;
  // an AI line is kept for good; the template only for an hour, so a later visit can still get the AI one
  await store.set(key, bio ?? fallback, bio ? undefined : { ttlSec: 3600 });
  return Response.json({ bio: bio ?? fallback, source: bio ? "groq" : "template" });
}
