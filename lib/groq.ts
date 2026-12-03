import "server-only";
import { createHash } from "node:crypto";
import cacheFile from "@/data/explain.cache.json";
import { BUDGET_MS, EXTRA } from "@/config/models";

/** Talks to Groq. Every caller has a template fallback, so nothing here can break the demo. */
const URL = "https://api.groq.com/openai/v1/chat/completions";
const memory = new Map<string, unknown>(Object.entries(cacheFile as Record<string, unknown>));
const cooling = new Map<string, number>(); // model -> time its rate limit resets

export const hasKey = () => Boolean(process.env.GROQ_API_KEY) && process.env.ROOKIE_OFFLINE !== "1";
export function cacheKey(parts: (string | number | undefined)[]): string {
  return createHash("sha1").update(parts.map((p) => p ?? "").join("|")).digest("hex").slice(0, 16);
}
const nums = (t: string) => t.match(/\d+/g) ?? [];
/** Every number the model wrote must come from the facts it was given. Otherwise it invented one. */
export const numbersOk = (out: string, source: string) => { const ok = new Set(nums(source)); return nums(out).every((n) => ok.has(n)); };

const complete_ = (v: unknown) => typeof v !== "string" || /[.!?)]$/.test(v.trim());
/** Cached value, ignoring any one-liner that was stored cut off. */
export const cached = <T>(key: string) => { const v = memory.get(key); return complete_(v) ? (v as T | undefined) : undefined; };
export const remember = (key: string, v: unknown) => { memory.set(key, v); };
export const memorySnapshot = () => Object.fromEntries(memory);

type Msg = { role: "system" | "user" | "assistant"; content: string };
type Opts = { models: readonly string[]; messages: Msg[]; budget: keyof typeof BUDGET_MS; maxTokens?: number; schema?: object; name?: string };

/** Try each model in turn until one answers. Returns the raw text, or null. */
async function complete(o: Opts): Promise<string | null> {
  if (!hasKey()) return null;
  const deadline = Date.now() + BUDGET_MS[o.budget];
  for (const model of o.models) {
    if ((cooling.get(model) ?? 0) > Date.now()) continue;
    const left = deadline - Date.now();
    if (left < 300) break;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), left);
    try {
      const res = await fetch(URL, {
        method: "POST", signal: ctrl.signal,
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model, messages: o.messages, temperature: 0.4, max_completion_tokens: o.maxTokens ?? 600, ...EXTRA[model],
          ...(o.schema ? { response_format: { type: "json_schema", json_schema: { name: o.name ?? "out", strict: true, schema: o.schema } } } : {}),
        }),
      });
      if (res.ok) {
        const choice = (await res.json()).choices?.[0];
        const text = choice?.message?.content;
        if (choice?.finish_reason === "length") { console.warn("groq", model, "cut off"); continue; }
        if (typeof text === "string" && text.trim()) return text;
        continue;
      }
      if (res.status === 429) cooling.set(model, Date.now() + retryAfter(res));
      console.warn("groq", model, res.status, (await res.text()).slice(0, 100));
    } catch (e) {
      console.warn("groq failed:", model, (e as Error).name);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
const retryAfter = (res: Response) => Math.min(60_000, (Number(res.headers.get("retry-after")) || 10) * 1000);

export async function json<T>(o: Opts & { schema: object; name: string }): Promise<T | null> {
  const t = await complete(o);
  if (!t) return null;
  try { return JSON.parse(t) as T; } catch { return null; }
}

/** One plain sentence. Strips quotes, labels and any stray reasoning tags. */
export async function sentence(o: Opts): Promise<string | null> {
  const t = await complete(o);
  if (!t) return null;
  const s = t.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^\s*(line|answer)\s*:\s*/i, "").trim().replace(/^["'“]|["'”]$/g, "").trim();
  // a line that doesn't end like a sentence was cut off somewhere: treat as a miss
  return s.length > 3 && s.length < 400 && /[.!?)]$/.test(s) ? s : null;
}

/** Streams text deltas from the first model that accepts the request. Yields nothing if none do. */
export async function* stream(o: Omit<Opts, "budget">): AsyncGenerator<string> {
  if (!hasKey()) return;
  for (const model of o.models) {
    if ((cooling.get(model) ?? 0) > Date.now()) continue;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), BUDGET_MS.ask);
    let res: Response;
    try {
      res = await fetch(URL, {
        method: "POST", signal: ctrl.signal,
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: o.messages, temperature: 0.5, max_completion_tokens: o.maxTokens ?? 500, stream: true, ...EXTRA[model] }),
      });
    } catch (e) { clearTimeout(timer); console.warn("groq stream failed:", model, (e as Error).name); continue; }
    if (!res.ok || !res.body) {
      clearTimeout(timer);
      if (res.status === 429) cooling.set(model, Date.now() + retryAfter(res));
      console.warn("groq stream", model, res.status);
      continue;
    }
    clearTimeout(timer);
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "", thinking = false;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          const data = line.replace(/^data: ?/, "").trim();
          if (!data || data === "[DONE]") continue;
          let d: string | undefined;
          try { d = JSON.parse(data).choices?.[0]?.delta?.content; } catch { continue; }
          if (!d) continue;
          if (d.includes("<think>")) thinking = true;
          if (thinking) { if (d.includes("</think>")) thinking = false; continue; }
          yield d;
        }
      }
    } catch (e) { console.warn("groq stream broke:", (e as Error).name); }
    return;
  }
}

const hits = new Map<string, number[]>();
/** Per-IP sliding window. Good enough for a demo on one instance. */
export function rateLimited(ip: string, max = 12, windowMs = 60_000): boolean {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  list.push(now); hits.set(ip, list);
  return list.length > max;
}

/** Cache keys for the featured match stay as they were (the warmed cache uses them); other matches get their own space. */
export const matchKey = (bundleId: string, parts: (string | number | undefined)[]) => cacheKey(bundleId === "featured" ? parts : [bundleId, ...parts]);
/** The warmed cache for the featured final was keyed on the old team codes. */
export const legacyTeam = (bundleId: string, t: string) => (bundleId !== "featured" ? t : t === "home" ? "ARG" : t === "away" ? "FRA" : t);
