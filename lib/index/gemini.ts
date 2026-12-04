import "server-only";
import { GoogleGenAI } from "@google/genai";
import { GEMINI } from "@/config/models";
import { z } from "zod";
import { fromWire, GEMINI_PROMPT, type GeminiIndex, geminiJsonSchema, mmss, sanitize, WireIndex } from "./gemini-schema";

export class IndexError extends Error {
  constructor(message: string, readonly userMessage: string, readonly retryable = true, readonly transient = false) { super(message); }
}

export const hasGemini = () => Boolean(process.env.GEMINI_API_KEY);

/**
 * One call with the video attached, through the model chain: "high demand" or an exhausted quota means
 * that model is out for a while, so go straight to the next one; other hiccups (a 504, a dropped
 * connection) get one more try on the same model first. Returns the reply text and the model that gave it.
 */
async function callWithVideo(url: string, knownDuration: number | null, prompt: string, schema: unknown, deadline: number, startAt = 0, signal?: AbortSignal): Promise<{ text: string; mi: number }> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  // without a checked length, never send Gemini more than the limit
  const videoMetadata = knownDuration == null ? { endOffset: `${GEMINI.maxSeconds}s` } : undefined;
  const models = [GEMINI.model, ...GEMINI.fallbacks.filter((m) => m !== GEMINI.model)];
  let mi = Math.min(startAt, models.length - 1), retried = false;
  for (;;) {
    const model = models[mi];
    const left = deadline - Date.now();
    if (left < 20_000) throw new IndexError("gemini budget spent", "The AI is busy right now. Try again in a few minutes.");
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ fileData: { fileUri: url, mimeType: "video/*" }, ...(videoMetadata ? { videoMetadata } : {}) }, { text: prompt }] }],
        config: { responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0.2, abortSignal: signal, httpOptions: { timeout: Math.min(GEMINI.timeoutMs, left) } },
      });
      return { text: res.text ?? "", mi };
    } catch (e) {
      const err = explain(e);
      if (!err.transient || signal?.aborted) throw err;
      const sameAgain = !retried && !/high demand|overloaded|not found|no longer available|quota|RESOURCE_EXHAUSTED|deadline|timed out|timeout|504/i.test(err.message);
      if (!sameAgain && mi === models.length - 1) throw err;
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
export async function watchHighlight(url: string, knownDuration: number | null, signal?: AbortSignal): Promise<GeminiIndex> {
  if (!hasGemini()) throw new IndexError("GEMINI_API_KEY missing", "Indexing isn't set up on this server yet (no Gemini key).", false);
  const deadline = Date.now() + GEMINI.budgetMs;
  let lastError = "", mi = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = attempt === 0 ? GEMINI_PROMPT : `${GEMINI_PROMPT}\n\nYour previous answer was not valid: ${lastError.slice(0, 600)}\nReturn JSON that matches the schema exactly.`;
    const reply = await callWithVideo(url, knownDuration, prompt, geminiJsonSchema, deadline, mi, signal);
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
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) return new IndexError(msg, "The AI is busy right now. Try again in a few minutes.", true, true);
  // a model this key or API version doesn't have is our configuration, not the video: move on to the next model
  if (/models\/[^ ]+ is not found|model .* not found|no longer available/i.test(msg)) return new IndexError(msg, "The AI couldn't watch this video right now. Try again in a minute.", true, true);
  if (status >= 500) return new IndexError(msg, "The AI is busy right now. Try again in a minute.", true, true);
  if (status === 400 || status === 403 || status === 404)
    return new IndexError(msg, "The AI couldn't open this video. It needs to be a public YouTube video.", false);
  if (/timeout|timed out|deadline/i.test(msg)) return new IndexError(msg, "Watching the video took too long. Try a shorter highlight.", true, true);
  return new IndexError(msg, "The AI couldn't watch this video right now. Try again in a minute.", true, /fetch failed|ECONNRESET|socket/i.test(msg));
}
