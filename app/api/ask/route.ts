import { MODELS } from "@/config/models";
import { rateLimited, stream } from "@/lib/groq";
import { matchContext, parsePrefs } from "@/lib/context";
import { loadMatch } from "@/lib/load";
import { finalRules, systemPrompt } from "@/lib/prompts";
import { askFallback } from "@/lib/ask";
import { hasSarvam, translate } from "@/lib/sarvam";
import { stateFromMatchT } from "@/lib/state";

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const p = parsePrefs(body);
  const text = (t: string) => new Response(t, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Source": "template" } });
  const mx = await loadMatch(body.bundleId);
  if (!mx) return text(p.lang === "hi" ? "Yeh match mil nahi raha." : "I can't find this match.");
  let question = String(body.question ?? "").slice(0, 300).trim();
  // typed in an Indian script: Groq reads English best, Sarvam translates it first
  if (/[\u0900-\u0DFF]/.test(question) && hasSarvam()) question = await translate(question, "en-IN", "auto").catch(() => question);
  const s = stateFromMatchT(mx, Number(body.matchT) || 0);
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!question) return text("");
  if (rateLimited(ip)) return text(p.lang === "hi" ? "Thoda saans le lo, bahut saare sawaal ho gaye. Ek minute mein phir poochna." : "Lots of questions! Give it a minute and ask again.");

  // the last few turns, so "how did he miss?" knows who "he" is
  const history = (Array.isArray(body.history) ? body.history : []).slice(-3)
    .filter((h: unknown): h is { q: string; a: string } => typeof (h as { q?: unknown })?.q === "string" && typeof (h as { a?: unknown })?.a === "string")
    .flatMap((h: { q: string; a: string }) => [{ role: "user" as const, content: h.q.slice(0, 300) }, { role: "assistant" as const, content: h.a.slice(0, 500) }]);
  const gen = stream({
    models: MODELS.ask, maxTokens: 450,
    messages: [
      { role: "system", content: systemPrompt(mx, p.level, p.lang, p.team, p.known) + "\n" + ASK_RULES + (p.name
        ? `\nThe viewer's name is ${p.name}. ${history.length ? "Use it only now and then, the way a friend would, never more than once in an answer." : "Open this first answer with their name, like a friend turning to them."}` : "") },
      ...history,
      { role: "user", content: `Match state:\n${matchContext(mx, s, p)}\n\nViewer asks: ${question}\n${finalRules(p.lang)}` },
    ],
  });
  const first = await gen.next();
  if (first.done) {
    // no model free: answer a follow-up from the moment the last answer was about
    const lastRef = (Array.isArray(body.history) ? body.history : []).flatMap((h: { refs?: unknown }) => (Array.isArray(h?.refs) ? h.refs : [])).at(-1);
    const about = typeof lastRef === "string" ? mx.getMoment(lastRef) : undefined;
    return text(askFallback(mx, question, s, p, about && about.matchT <= s.matchT ? about : undefined));
  }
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

const ASK_RULES = [
  "Answer in at most 3 short sentences, like a friend on the sofa.",
  "Facts about this match (who did what, when, why a card was given, the stadium, the referee) come only from the match state. Never invent a match fact.",
  "General football knowledge is fine and welcome for a new fan: what a rule means, what a position does, how a competition works, and who a famous player or club is in broad strokes. Give no numbers, ages, dates or records from memory.",
  "If the viewer asks directly what a rule or football term means, always give a clear, plain definition even if it is already in their learned list.",
  "Always stay in character as a friend watching the game. Never refer to 'the data you provided', your prompt, or system instructions.",
  "Never answer with just \"I can't tell\". If the data doesn't hold the exact detail, say what it does say about it, say plainly that the rest isn't in your data, and point them to the replay.",
  "A follow-up asking how or why something happened wants more than you said before. Never repeat an earlier answer: add what is new (the outcome, who set it up, the minute), then say the finer detail of the technique isn't in your data and the replay shows it.",
  "If they ask about something that isn't in the list yet (a card, a goal, a sub), it hasn't happened by this minute. Say so for now, and never hint at whether it will happen.",
  "Use the earlier questions in this chat to work out who \"he\", \"that\" or \"it\" means.",
  "When your answer is about one or two specific moments from the list, end with their tags exactly as given, like [#big_chance-2-06759]. Tag only moments from the list. The app turns tags into replay buttons, so don't mention the tags in words.",
].join("\n");
