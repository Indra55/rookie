import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const STATS_COOKIE = "rookie_stats_auth";
const PAYLOAD = "rookie-stats-session-v1";

function safeEq(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function adminPasscode(): string | null {
  const raw = process.env.ROOKIE_ADMIN_KEY?.trim();
  return raw ? raw : null;
}

export function verifyPasscode(given: string | undefined): boolean {
  const want = adminPasscode();
  if (!want || !given) return false;
  return safeEq(given.trim(), want);
}

export function makeSessionToken(): string | null {
  const secret = adminPasscode();
  if (!secret) return null;
  return createHmac("sha256", secret).update(PAYLOAD).digest("hex");
}

export function verifySessionCookie(token: string | undefined): boolean {
  const expected = makeSessionToken();
  if (!expected || !token) return false;
  return safeEq(token, expected);
}
