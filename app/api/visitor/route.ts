import { z } from "zod";
import { rateLimited } from "@/lib/groq";
import { recordVisit } from "@/lib/visitors";

export const dynamic = "force-dynamic";

const Body = z.object({
  id: z.uuid(),
  // letters, marks, spaces and a little punctuation: enough for real names in any script
  name: z.string().trim().min(1).max(40).regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u),
  timezone: z.string().max(64).optional(),
  language: z.string().max(32).optional(),
  screen: z.string().max(24).optional(),
  viewport: z.string().max(24).optional(),
  platform: z.string().max(48).optional(),
  cores: z.number().int().min(0).max(256).optional(),
  memoryGb: z.number().min(0).max(1024).optional(),
  touch: z.boolean().optional(),
  referrer: z.string().max(300).optional(),
  path: z.string().max(120).optional(),
});

function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "local";
}

/** The match menu says who opened it. Saved to the SQLite file in lib/visitors.ts. */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (rateLimited(`visitor:${ip}`, 20)) return Response.json({ ok: false }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Just your first name, in letters." }, { status: 400 });

  const d = parsed.data;
  const country = req.headers.get("cf-ipcountry") ?? "";
  const rawCity = req.headers.get("cf-ipcity") ?? "";
  let city = rawCity;
  try {
    city = decodeURIComponent(rawCity);
  } catch {
    // keep raw header value
  }

  try {
    recordVisit(d.id, d.name.replace(/\s+/g, " "), {
      userAgent: req.headers.get("user-agent") ?? "",
      ip: ip === "local" ? "" : ip,
      country: country === "XX" || country === "T1" ? "" : country,
      city,
      timezone: d.timezone,
      language: d.language,
      screen: d.screen,
      viewport: d.viewport,
      platform: d.platform,
      cores: d.cores,
      memoryGb: d.memoryGb,
      touch: d.touch,
      referrer: d.referrer || req.headers.get("referer") || "",
      path: d.path,
    });
  } catch (e) {
    console.error("visitor:", (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true });
}
