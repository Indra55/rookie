import { MODELS } from "@/config/models";
import { cached, legacyTeam, matchKey, numbersOk, remember, sentence } from "@/lib/groq";
import { momentOrNull, parsePrefs } from "@/lib/context";
import { loadMatch } from "@/lib/load";
import { cardLine, facts, lines, type Depth } from "@/lib/moments";
import { finalRules, systemPrompt } from "@/lib/prompts";
import { scoreLine, stateFromMatchT } from "@/lib/state";
import { stakesAt } from "@/lib/stakes";
import { clean } from "@/lib/scenes";

/** Card lines and the stakes line, phrased for the viewer. Templates are the floor. */

const SHOOTOUT = new Set(["shootout", "kick_to_win", "kick_to_survive", "over"]);

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const mx = await loadMatch(body.bundleId);
  if (!mx) return Response.json({ line: "", source: "none" });
  const p = parsePrefs(body);
  const kind = body.kind === "stakes" ? "stakes" : "card";
  let fallback: string, key: string, ask: string, suffix = "", source = "";
  if (kind === "stakes") {
    const s = stateFromMatchT(mx, Number(body.matchT) || 0);
    const st = stakesAt(mx, s, p.lang);
    fallback = st.line;
    // Shootout maths is easy to get wrong and costly when wrong: code says it, word for word.
    if (SHOOTOUT.has(st.code)) return Response.json({ line: fallback, source: "template" });
    key = matchKey(mx.id, ["stakes", st.code, s.score.home, s.score.away, s.pens.home, s.pens.away, s.kicks.length, Math.floor(st.minutesLeft / 5), p.level, p.lang, legacyTeam(mx.id, p.team)]);
    ask = `Rephrase this situation for the viewer in at most 22 words, keeping every number exact: "${stakesAt(mx, s, "en").line}". Rule to know: ${st.next}. Reply with the sentence only.`;
    source = stakesAt(mx, s, "en").line + " " + st.next;
  } else {
    const m = momentOrNull(mx, body.momentId);
    if (!m) return Response.json({ line: "", source: "none" });
    const depth: Depth = (["full", "short", "headline"] as const).includes(body.depth) ? body.depth : "full";
    fallback = cardLine(mx, m, p.level, p.lang, depth);
    if (depth === "headline") return Response.json({ line: fallback, source: "template" });
    key = matchKey(mx.id, ["card", m.id, p.level, p.lang, legacyTeam(mx.id, p.team)]);
    const before = stateFromMatchT(mx, m.matchT - 0.5), after = stateFromMatchT(mx, m.matchT + 0.5);
    const f = JSON.stringify({ ...facts(mx, m), score_before: scoreLine(mx, before), score_after: scoreLine(mx, after) });
    source = f;
    ask = `Facts: ${f}\nDo not predict what happens next. Do not explain any rule. Mention the score only if this moment changed it.\nIn one sentence of at most 18 words, say what just happened, for this viewer. Reply with the sentence only.`;
    if (depth === "full") suffix = lines(mx, m, p.level, p.lang)[1];
  }
  const hit = cached<string>(key);
  if (hit && numbersOk(hit, source) && !(p.team === "NEU" && /\b(we|us|our|hum|humare|hamara|hamari)\b/i.test(hit))) return Response.json({ line: hit + (suffix ? ` ${suffix}` : ""), source: "cache" });
  const r = await sentence({
    models: MODELS.line, budget: "line", maxTokens: 320,
    messages: [{ role: "system", content: systemPrompt(mx, p.level, p.lang, p.team, p.known) }, { role: "user", content: `${ask}\n${finalRules(p.lang)}` }],
  });
  // a neutral viewer has no "we"
  const sided = p.team === "NEU" && r && /\b(we|us|our|hum|humare|hamara|hamari)\b/i.test(r);
  const line = r && !sided && numbersOk(r, source) ? clean(r) : null;
  if (line) remember(key, line);
  return Response.json({ line: line ? line + (suffix ? ` ${suffix}` : "") : fallback, source: line ? "groq" : "template" });
}
