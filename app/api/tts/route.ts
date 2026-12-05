import { rateLimited } from "@/lib/groq";
import { hasSarvam, isVoiceLang, SarvamError, speech } from "@/lib/sarvam";

/** A line read out in an Indian voice, as MP3. 503 without a key: the browser then uses its own voice. */
export async function POST(req: Request) {
  if (!hasSarvam()) return new Response(null, { status: 503 });
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const text = String(body.text ?? "").trim().slice(0, 600);
  const lang = isVoiceLang(body.lang) ? body.lang : "en-IN";
  if (!text) return new Response(null, { status: 400 });
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (rateLimited(`tts:${ip}`, 40)) return new Response(null, { status: 429 });
  try {
    const mp3 = await speech(text, lang);
    return new Response(new Uint8Array(mp3), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch (e) {
    console.warn("tts:", (e as Error).message);
    return new Response(null, { status: e instanceof SarvamError && e.status === 429 ? 429 : 502 });
  }
}
