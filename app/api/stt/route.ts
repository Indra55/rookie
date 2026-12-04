import { rateLimited } from "@/lib/groq";
import { loadMatch } from "@/lib/load";
import { hasSarvam, transcribe, translate } from "@/lib/sarvam";
import { TONGUES } from "@/lib/tongues";

/**
 * A spoken question, in any Indian language -> what was said (to show), the same in English (to ask with)
 * and the language it was in (to answer in). Player names go to Sarvam as key terms so "Lewandowski" survives.
 */
export async function POST(req: Request) {
  if (!hasSarvam()) return Response.json({ error: "off" }, { status: 503 });
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (rateLimited(`stt:${ip}`, 20)) return Response.json({ error: "busy" }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob) || file.size < 800) return Response.json({ error: "empty" }, { status: 400 });
  if (file.size > 2_000_000) return Response.json({ error: "long" }, { status: 413 });
  const mx = await loadMatch(form?.get("bundleId"));
  const keyterms = mx ? [...new Set([mx.teamName("home"), mx.teamName("away"), ...mx.players.filter((p) => p.id > 0).map((p) => p.short)])] : [];
  try {
    const heard = await transcribe(file, keyterms);
    if (!heard.text) return Response.json({ text: "", english: "", lang: heard.lang });
    const indic = TONGUES.find((t) => t.code === heard.lang);
    const english = indic ? await translate(heard.text, "en-IN", indic.code).catch(() => heard.text) : heard.text;
    return Response.json({ text: heard.text, english, lang: indic ? indic.code : "en-IN" });
  } catch (e) {
    console.warn("stt:", (e as Error).message);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
