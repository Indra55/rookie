import { cookies } from "next/headers";
import { rateLimited } from "@/lib/groq";
import { adminPasscode, makeSessionToken, STATS_COOKIE, verifyPasscode } from "@/lib/statsAuth";

export const dynamic = "force-dynamic";

function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (rateLimited(`stats-auth:${ip}`, 10)) {
    return Response.json({ ok: false, error: "Too many tries. Wait a minute." }, { status: 429 });
  }
  if (!adminPasscode()) {
    return Response.json({ ok: false, error: "Stats passcode is not configured." }, { status: 503 });
  }
  const body = (await req.json().catch(() => null)) as { passcode?: unknown } | null;
  const given = typeof body?.passcode === "string" ? body.passcode : undefined;
  if (!verifyPasscode(given)) {
    return Response.json({ ok: false, error: "Wrong passcode." }, { status: 401 });
  }

  const token = makeSessionToken()!;
  const jar = await cookies();
  jar.set(STATS_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return Response.json({ ok: true });
}

export async function DELETE() {
  const jar = await cookies();
  jar.delete(STATS_COOKIE);
  return Response.json({ ok: true });
}
