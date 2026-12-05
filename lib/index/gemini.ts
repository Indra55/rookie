import "server-only";
import { GoogleGenAI } from "@google/genai";
import { GEMINI } from "@/config/models";
import { z } from "zod";
import { fromWire, GEMINI_PROMPT, type GeminiIndex, geminiJsonSchema, mmss, sanitize, WireIndex } from "./gemini-schema";

/** GEMINI_OVERLOADED: Google's servers said "high demand" (5xx). GEMINI_QUOTA: this key hit its rate limit (429). */
export type IndexErrorCode = "GEMINI_OVERLOADED" | "GEMINI_QUOTA";

export class IndexError extends Error {
  constructor(message: string, readonly userMessage: string, readonly retryable = true, readonly transient = false, readonly code?: IndexErrorCode) { super(message); }
}

/** Shown while the indexer waits out Gemini being overloaded; null once a model answers. */
export type OnWait = (note: string | null) => Promise<void> | void;

/** Waits between full passes over the model chain while every model is overloaded. */
const WAITS_MS = [5_000, 10_000, 20_000, 30_000];

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, fail) => {
  const t = setTimeout(ok, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); fail(new IndexError("cancelled", "Indexing was cancelled.", false)); }, { once: true });
});

const statusOf = (err: IndexError) => /\b(5\d\d)\b/.exec(err.message)?.[1] ?? "503";

/** The error to end on once every model stayed overloaded through the retries: say plainly whose side it's on. */
function gaveUp(err: IndexError, passes: number, startedAt: number): IndexError {
  if (passes === 0 || !err.code) return err;
  const mins = Math.max(1, Math.round((Date.now() - startedAt) / 60_000));
  const tried = `Rookie kept retrying for ${mins === 1 ? "about a minute" : `${mins} minutes`}`;
  const user = err.code === "GEMINI_OVERLOADED"
    ? `Google's Gemini servers are overloaded right now (error ${statusOf(err)}), so they can't watch videos at the moment. This is on Google's side, not Rookie's. ${tried}. Try again in a few minutes.`
    : `Rookie has hit its Gemini rate limit for now (error 429). ${tried}. Try again in a few minutes.`;
  return new IndexError(err.message, user, true, true, err.code);
}

export const hasGemini = () => Boolean(process.env.GEMINI_API_KEY);

/**
 * One call with the video attached, through the model chain: "high demand" or an exhausted quota means
 * that model is out for a while, so go straight to the next one; other hiccups (a 504, a dropped
 * connection) get one more try on the same model first. Returns the reply text and the model that gave it.
 */
async function callWithVideo(url: string, knownDuration: number | null, prompt: string, schema: unknown, deadline: number, startAt = 0, signal?: AbortSignal, onWait?: OnWait): Promise<{ text: string; mi: number }> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  // without a checked length, never send Gemini more than the limit
  const videoMetadata = knownDuration == null ? { endOffset: `${GEMINI.maxSeconds}s` } : undefined;
  const models = [GEMINI.model, ...GEMINI.fallbacks.filter((m) => m !== GEMINI.model)];
  let mi = Math.min(startAt, models.length - 1), retried = false, passes = 0, last: IndexError | null = null;
  const startedAt = Date.now();
  for (;;) {
    const model = models[mi];
    const left = deadline - Date.now();
    if (left < 20_000) throw last ? gaveUp(last, passes, startedAt) : new IndexError("gemini budget spent", "The AI is busy right now. Try again in a few minutes.");
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ fileData: { fileUri: url, mimeType: "video/*" }, ...(videoMetadata ? { videoMetadata } : {}) }, { text: prompt }] }],
        config: { responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0.2, abortSignal: signal, httpOptions: { timeout: Math.min(GEMINI.timeoutMs, left) } },
      });
      if (passes) await onWait?.(null);
      return { text: res.text ?? "", mi };
    } catch (e) {
      const err = explain(e);
      if (!err.transient || signal?.aborted) throw err;
      if (err.code || !last?.code) last = err; // a retired fallback's 404 shouldn't hide that the rest were overloaded
      const sameAgain = !retried && !/high demand|overloaded|not found|no longer available|quota|RESOURCE_EXHAUSTED|deadline|timed out|timeout|504/i.test(err.message);
      if (!sameAgain && mi === models.length - 1) {
        // every model is out: an overload usually passes within a minute or two, so wait it out while the budget lasts
        const out = last ?? err;
        const wait = WAITS_MS[Math.min(passes, WAITS_MS.length - 1)];
        if (!out.code || deadline - Date.now() - wait < 30_000) throw gaveUp(out, passes, startedAt);
        passes++;
        console.warn(`gemini: every model ${out.code === "GEMINI_QUOTA" ? "rate-limited" : "overloaded"}, pass ${passes}, waiting ${wait / 1000}s`);
        await onWait?.(out.code === "GEMINI_OVERLOADED"
          ? `Google's Gemini servers are overloaded right now (${statusOf(out)}). Not a Rookie problem: retrying automatically (attempt ${passes + 1})…`
          : `Rookie hit its Gemini rate limit (429). Retrying automatically (attempt ${passes + 1})…`);
        await sleep(wait, signal);
        mi = 0; retried = false; last = null;
        continue;
      }
      console.warn(`gemini ${model}: ${err.message.slice(0, 90)} -> ${sameAgain ? "retrying" : `trying ${models[mi + 1]}`}`);
      if (sameAgain) { retried = true; await new Promise((ok) => setTimeout(ok, 4000)); } else { mi++; retried = false; }
    }
  }
}

/** The model that answered last, so a follow-up call skips the ones already found to be out. */
let lastModel = 0;

/**
 * Gemini watches the highlight straight from its YouTube URL (nothing is downloaded) and logs teams,
 * clock readings and moments. Invalid JSON gets one retry with the validation error attached.
 */
export async function watchHighlight(url: string, knownDuration: number | null, signal?: AbortSignal, onWait?: OnWait): Promise<GeminiIndex> {
  if (!hasGemini()) throw new IndexError("GEMINI_API_KEY missing", "Indexing isn't set up on this server yet (no Gemini key).", false);
  const deadline = Date.now() + GEMINI.budgetMs;
  let lastError = "", mi = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = attempt === 0 ? GEMINI_PROMPT : `${GEMINI_PROMPT}\n\nYour previous answer was not valid: ${lastError.slice(0, 600)}\nReturn JSON that matches the schema exactly.`;
    const reply = await callWithVideo(url, knownDuration, prompt, geminiJsonSchema, deadline, mi, signal, onWait);
    mi = lastModel = reply.mi; // once one answers, the JSON retry stays on it
    let parsed: unknown;
    try { parsed = JSON.parse(reply.text); } catch { lastError = "the reply was not JSON"; continue; }
    const r = WireIndex.safeParse(parsed);
    if (r.success) {
      // Gemini's own idea of the length is unreliable (409 s for a 249 s video): without a checked length,
      // the last position it mentions stands in, capped at the limit
      const g = fromWire(r.data, knownDuration ?? 0);
      const duration = knownDuration ?? Math.min(GEMINI.maxSeconds, Math.max(0, ...g.clockSamples.map((c) => c.videoT), ...g.moments.map((m) => m.videoT)) + 5);
      return sanitize({ ...g, video: { durationSeconds: duration } }, duration);
    }
    lastError = r.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }
  throw new IndexError(`Gemini returned invalid JSON twice: ${lastError}`, "The AI couldn't make sense of this video. Try another highlight, ideally from an official league or broadcaster channel.");
}

export interface Wanted { id: string; minute: string; what: string }
const Located = z.object({ found: z.array(z.object({ id: z.string(), at: z.string().nullable().describe("MM:SS position in the video, or null if the video doesn't show it"), confidence: z.number() })) });
const locatedSchema = (() => { const s = z.toJSONSchema(Located, { target: "draft-2020-12" }) as Record<string, unknown>; delete s.$schema; return s; })();

/**
 * Second look, once the data provider has said what happened: "where in the video is each of these?"
 * Asked about by name and minute, a model finds moments it skipped when logging everything on its own
 * (the lite fallback logged only goals and missed a penalty). Best effort: null when the call didn't work out.
 */
export async function locateEvents(url: string, knownDuration: number, wanted: Wanted[], budgetMs: number, signal?: AbortSignal): Promise<Map<string, { videoT: number; confidence: number }> | null> {
  const out = new Map<string, { videoT: number; confidence: number }>();
  if (!wanted.length || budgetMs < 25_000 || !hasGemini()) return null;
  const prompt = [
    "This is a football highlight video. A data provider says these events happened in the match:",
    ...wanted.map((w) => `- id ${w.id}: ${w.minute} ${w.what}`),
    "For each id, give the position in the video as MM:SS (from the start of the video, 01:27 means 1 minute 27 seconds in) where it happens: the moment the ball is struck, the foul is given or the card is shown, in live play, not a replay.",
    "Use the on-screen match clock to tell events apart. If the video does not show the event, set at to null. Do not guess. Do not use em dashes.",
  ].join("\n");
  try {
    const reply = await callWithVideo(url, knownDuration, prompt, locatedSchema, Date.now() + budgetMs, lastModel, signal);
    const r = Located.safeParse(JSON.parse(reply.text));
    if (!r.success) return null;
    for (const f of r.data.found) {
      const t = f.at == null ? NaN : mmss(f.at);
      if (Number.isFinite(t) && t >= 0 && t <= knownDuration && f.confidence >= 0.5 && wanted.some((w) => w.id === f.id)) out.set(f.id, { videoT: t, confidence: f.confidence });
    }
  } catch (e) { console.warn("gemini locate:", (e as Error).message.slice(0, 120)); return null; }
  return out;
}

/** The API's own status code wins over words in the message ("UNAVAILABLE" is a 503, not a private video). */
export function explain(e: unknown): IndexError {
  const msg = e instanceof Error ? e.message : String(e);
  const status = Number((e as { status?: number })?.status) || Number(/"code"\s*:\s*(\d{3})/.exec(msg)?.[1]) || Number(/\b([45]\d\d)\b/.exec(msg)?.[1]) || 0;
  if (/abort/i.test(msg) && !status) return new IndexError(msg, "Indexing was cancelled.", false);
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) return new IndexError(msg, "Rookie has hit its Gemini rate limit for now (error 429). Try again in a few minutes.", true, true, "GEMINI_QUOTA");
  // a model this key or API version doesn't have is our configuration, not the video: move on to the next model
  if (/models\/[^ ]+ is not found|model .* not found|no longer available/i.test(msg)) return new IndexError(msg, "The AI couldn't watch this video right now. Try again in a minute.", true, true);
  if (status >= 500) return new IndexError(msg, `Google's Gemini servers are overloaded right now (error ${status}). This is on Google's side, not Rookie's. Try again in a minute.`, true, true, "GEMINI_OVERLOADED");
  if (status === 400 || status === 403 || status === 404)
    return new IndexError(msg, "The AI couldn't open this video. It needs to be a public YouTube video.", false);
  if (/timeout|timed out|deadline/i.test(msg)) return new IndexError(msg, "Watching the video took too long. Try a shorter highlight.", true, true);
  return new IndexError(msg, "The AI couldn't watch this video right now. Try again in a minute.", true, /fetch failed|ECONNRESET|socket/i.test(msg));
}
