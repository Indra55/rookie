import { z } from "zod";
import { rateLimited } from "@/lib/groq";
import { recordVisit } from "@/lib/visitors";

export const dynamic = "force-dynamic";

const Body = z.object({
  id: z.uuid(),
  // letters, marks, spaces and a little punctuation: enough for real names in any script
  name: z.string().trim().min(1).max(40).regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u),
});

/** The match menu says who opened it. Saved to the SQLite file in lib/visitors.ts. */
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (rateLimited(`visitor:${ip}`, 20)) return Response.json({ ok: false }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Just your first name, in letters." }, { status: 400 });
  try {
    recordVisit(parsed.data.id, parsed.data.name.replace(/\s+/g, " "), req.headers.get("user-agent") ?? "");
  } catch (e) {
    console.error("visitor:", (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true });
}
