import "server-only";
import { createHash } from "node:crypto";
import { store } from "./store";
import { TONGUES, type VoiceLang } from "./tongues";

/**
 * Sarvam AI: Indian-language voices (Bulbul), speech recognition that hears any Indian language (Saaras),
 * and translation (Mayura). Every result is cached by its input, so a line said twice is paid for once.
 * Without SARVAM_API_KEY the routes answer 503 and the browser falls back to its own voice and mic.
 */
const BASE = "https://api.sarvam.ai";
export const hasSarvam = () => Boolean(process.env.SARVAM_API_KEY) && process.env.ROOKIE_OFFLINE !== "1";
const sha = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 20);
const headers = () => ({ "api-subscription-key": process.env.SARVAM_API_KEY! });

export class SarvamError extends Error { constructor(readonly status: number, message: string) { super(message); } }
async function fail(r: Response): Promise<never> {
  const body = await r.text().catch(() => "");
  throw new SarvamError(r.status, `sarvam ${r.status}: ${body.slice(0, 300)}`);
}

export const TTS = {
  model: process.env.SARVAM_TTS_MODEL ?? "bulbul:v3",
  speaker: process.env.SARVAM_TTS_SPEAKER ?? "shubh",
};

/** Text -> MP3, in an Indian voice for the language. Cached for good. */
export async function speech(text: string, lang: VoiceLang): Promise<Buffer> {
  const key = `tts:v1:${TTS.model}:${TTS.speaker}:${lang}:${sha(text)}`;
  const hit = await store.get<string>(key);
  if (hit) return Buffer.from(hit, "base64");
  const r = await fetch(`${BASE}/text-to-speech`, {
    method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ text: text.slice(0, 2500), language_code: lang, model: TTS.model, speaker: TTS.speaker, pace: 1.05, speech_sample_rate: 24000, output_audio_codec: "mp3" }),
  });
  if (!r.ok) await fail(r);
  const j = (await r.json()) as { audios?: string[] };
  const b64 = j.audios?.[0];
  if (!b64) throw new SarvamError(502, "sarvam: no audio");
  await store.set(key, b64);
  return Buffer.from(b64, "base64");
}

/** Spoken audio -> what was said, in its own language and script, plus the language heard. */
export async function transcribe(file: Blob, keyterms: string[] = []): Promise<{ text: string; lang: string | null }> {
  // Sarvam rejects MIME parameters like "audio/webm;codecs=opus"; strip everything from ";" onwards.
  const mime = (file.type || "audio/webm").split(";")[0].trim() || "audio/webm";
  const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "mp4" : mime.includes("wav") ? "wav" : mime.includes("mpeg") || mime.includes("mp3") ? "mp3" : "webm";
  const clean = new Blob([await file.arrayBuffer()], { type: mime });
  const form = new FormData();
  form.append("file", clean, `question.${ext}`);
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", "unknown");
  // player names are the words a general model gets wrong most
  if (keyterms.length) form.append("keyterms", JSON.stringify(keyterms.slice(0, 50).map((k) => k.slice(0, 64))));
  const r = await fetch(`${BASE}/speech-to-text`, { method: "POST", headers: headers(), body: form, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) await fail(r);
  const j = (await r.json()) as { transcript?: string; language_code?: string | null };
  return { text: (j.transcript ?? "").trim(), lang: j.language_code ?? null };
}

/** Translate one string. `from` "auto" lets Mayura work out the source. Colloquial: a friend, not a textbook. */
export async function translate(text: string, to: VoiceLang, from: VoiceLang | "auto" = "en-IN"): Promise<string> {
  const input = text.trim();
  if (!input || to === from) return text;
  const key = `tr:v1:${from}:${to}:${sha(input)}`;
  const hit = await store.get<string>(key);
  if (hit) return hit;
  const r = await fetch(`${BASE}/translate`, {
    method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({ input: input.slice(0, 1000), source_language_code: from, target_language_code: to, model: "mayura:v1", mode: "modern-colloquial", numerals_format: "international" }),
  });
  if (!r.ok) await fail(r);
  const out = ((await r.json()) as { translated_text?: string }).translated_text?.trim();
  if (!out) throw new SarvamError(502, "sarvam: empty translation");
  await store.set(key, out);
  return out;
}

export const isVoiceLang = (x: unknown): x is VoiceLang => typeof x === "string" && (x === "en-IN" || TONGUES.some((t) => t.code === x));
