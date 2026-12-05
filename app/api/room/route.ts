import { MODELS } from "@/config/models";
import { cached, legacyTeam, matchKey, numbersOk, remember, sentence } from "@/lib/groq";
import { momentOrNull, parsePrefs } from "@/lib/context";
import { loadMatch } from "@/lib/load";
import { facts } from "@/lib/moments";
import { MOOD_LABEL, moodAt, whyTemplate } from "@/lib/mood";
import { finalRules, systemPrompt } from "@/lib/prompts";
import { scoreLine, stateFromMatchT } from "@/lib/state";
import { clean } from "@/lib/scenes";

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const mx = await loadMatch(body.bundleId);
  const p = parsePrefs(body);
  if (!mx) return Response.json({ why: "", source: "none" });
  const m = momentOrNull(mx, body.momentId);
  const fallback = whyTemplate(mx, m, p.team, p.lang);
  if (!m) return Response.json({ why: fallback, source: "template" });
  const key = matchKey(mx.id, ["room", m.id, legacyTeam(mx.id, p.team), p.lang]);
  const s = stateFromMatchT(mx, m.matchT + 1);
  const source = `${scoreLine(mx, s)} ${JSON.stringify(facts(mx, m))}`;
  const hit = cached<string>(key);
  if (hit && numbersOk(hit, source)) return Response.json({ why: hit, source: "cache" });
  const mood = moodAt(mx, s, p.team);
  const r = await sentence({
    models: MODELS.line, budget: "line", maxTokens: 320,
    messages: [
      { role: "system", content: systemPrompt(mx, "new", p.lang, p.team, []) },
      { role: "user", content: `The room mood is "${MOOD_LABEL[mood.mood].en}". Score now: ${scoreLine(mx, s)}. What just happened: ${JSON.stringify(facts(mx, m))}.\nIn one sentence of at most 16 words, tell the viewer why the room feels this way. Reply with the sentence only.\n${finalRules(p.lang)}` },
    ],
  });
  const why = r && numbersOk(r, source) ? clean(r) : null;
  if (why) remember(key, why);
  return Response.json({ why: why ?? fallback, source: why ? "groq" : "template" });
}
