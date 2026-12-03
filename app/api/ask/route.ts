import { MODELS } from "@/config/models";
import { rateLimited, stream } from "@/lib/groq";
import { matchContext, parsePrefs } from "@/lib/context";
import { loadMatch } from "@/lib/load";
import { finalRules, systemPrompt } from "@/lib/prompts";
import { askFallback } from "@/lib/ask";
import { stateFromMatchT } from "@/lib/state";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const p = parsePrefs(body);
  const text = (t: string) => new Response(t, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Source": "template" } });
  const mx = await loadMatch(body.bundleId);
  if (!mx) return text(p.lang === "hi" ? "Yeh match mil nahi raha." : "I can't find this match.");
  const question = String(body.question ?? "").slice(0, 300).trim();
  const s = stateFromMatchT(mx, Number(body.matchT) || 0);
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!question) return text("");
  if (rateLimited(ip)) return text(p.lang === "hi" ? "Thoda saans le lo, bahut saare sawaal ho gaye. Ek minute mein phir poochna." : "Lots of questions! Give it a minute and ask again.");

  const gen = stream({
    models: MODELS.ask, maxTokens: 400,
    messages: [
      { role: "system", content: systemPrompt(mx, p.level, p.lang, p.team, p.known) + "\nAnswer in at most 3 short sentences. Answer from the match state below only. If the answer is not in it, say you can't tell from here." },
      { role: "user", content: `Match state:\n${matchContext(mx, s, p)}\n\nViewer asks: ${question}\n${finalRules(p.lang)}` },
    ],
  });
  const first = await gen.next();
  if (first.done) return text(askFallback(mx, question, s, p));
  const enc = new TextEncoder();
  const body$ = new ReadableStream({
    async start(c) {
      c.enqueue(enc.encode(scrub(first.value)));
      for await (const d of gen) c.enqueue(enc.encode(scrub(d)));
      c.close();
    },
  });
  return new Response(body$, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Source": "groq", "Cache-Control": "no-store" } });
}
const scrub = (t: string) => t.replace(/\s*[—–]\s*/g, ", ");
