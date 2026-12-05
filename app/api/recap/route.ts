import { MODELS } from "@/config/models";
import { cached, json, legacyTeam, matchKey, remember } from "@/lib/groq";
import { parsePrefs } from "@/lib/context";
import { loadMatch } from "@/lib/load";
import { finalRules, systemPrompt } from "@/lib/prompts";
import { recapFacts, recapTemplate } from "@/lib/recap";
import { clean } from "@/lib/scenes";

const SCHEMA = { type: "object", additionalProperties: false, required: ["lines"], properties: { lines: { type: "array", items: { type: "string" } } } };

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const p = parsePrefs(body);
  const mx = await loadMatch(body.bundleId);
  if (!mx) return Response.json({ lines: [], source: "none" });
  const key = matchKey(mx.id, ["recap", legacyTeam(mx.id, p.team), p.lang, p.level]);
  const hit = cached<string[]>(key);
  if (hit) return Response.json({ lines: hit, source: "cache" });
  const r = await json<{ lines: string[] }>({
    models: MODELS.script, name: "recap", schema: SCHEMA, budget: "recap", maxTokens: 500,
    messages: [
      { role: "system", content: systemPrompt(mx, p.level, p.lang, p.team, p.known) },
      { role: "user", content: `${recapFacts(mx)}\nWrite the match in exactly 3 lines, each at most 18 words, for this viewer.\n${finalRules(p.lang)}` },
    ],
  });
  const lines = r?.lines?.length === 3 ? r.lines.map(clean) : null;
  if (lines) remember(key, lines);
  return Response.json({ lines: lines ?? recapTemplate(mx, p.lang), source: lines ? "groq" : "template" });
}
