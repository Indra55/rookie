import "server-only";
import type { MatchBundle } from "./bundle";
import { featuredBundle } from "./featured";
import { Match } from "./match";
import { store } from "./store";

/**
 * Bump when indexing changes in a way that makes old bundles wrong: matches indexed before are then
 * indexed again on the next paste. 2: Gemini positions as MM:SS (seconds drifted by up to two minutes).
 */
export const INDEX_VERSION = 2;
export const bundleKey = (id: string) => `bundle:v${INDEX_VERSION}:${id}`;
const BUNDLE_ID = /^(featured|yt-[A-Za-z0-9_-]{11})$/;
const memo = new Map<string, Match>();

/** The bundle for an id: the featured final from the repo, anything else from the store. */
export async function loadBundle(id: unknown): Promise<MatchBundle | null> {
  const key = typeof id === "string" && id ? id : "featured";
  if (!BUNDLE_ID.test(key)) return null;
  if (key === "featured") return featuredBundle();
  return store.get<MatchBundle>(bundleKey(key));
}

/** Bundles never change once written (bios live in their own keys), so the wrapped Match is memoised per instance. */
export async function loadMatch(id: unknown): Promise<Match | null> {
  const key = typeof id === "string" && id ? id : "featured";
  const hit = memo.get(key);
  if (hit) return hit;
  const b = await loadBundle(key);
  if (!b) return null;
  const mx = new Match(b);
  memo.set(key, mx);
  return mx;
}

export async function saveBundle(b: MatchBundle) {
  await store.set(bundleKey(b.id), b);
  memo.delete(b.id);
}
