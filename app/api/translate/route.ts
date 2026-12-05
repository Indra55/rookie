import { rateLimited } from "@/lib/groq";
import { hasSarvam, isVoiceLang, translate } from "@/lib/sarvam";

/** English lines -> the viewer's language. Lines that fail come back untouched, so the page never goes blank. */
export async function POST(req: Request) {
  if (!hasSarvam()) return Response.json({ out: null }, { status: 503 });
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const to = body.to;
  const texts: string[] = Array.isArray(body.texts) ? body.texts.filter((t: unknown): t is string => typeof t === "string").slice(0, 24) : [];
  if (!isVoiceLang(to) || !texts.length) return Response.json({ out: [] }, { status: 400 });
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (rateLimited(`tr:${ip}`, 60)) return Response.json({ out: texts });
  const out = await Promise.all(texts.map((t) => translate(t.slice(0, 1000), to).catch((e) => { console.warn("translate:", (e as Error).message); return t; })));
  return Response.json({ out });
}
