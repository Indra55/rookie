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

export interface IndexedMatchSummary {
  id: string;
  href: string;
  home: { name: string; code: string; color: string; crest?: string };
  away: { name: string; code: string; color: string; crest?: string };
  competition: string;
  round: string;
  date: string;
  momentCount: number;
  durationSec: number;
  featured: boolean;
}

const toSummary = (b: MatchBundle, featured: boolean): IndexedMatchSummary => ({
  id: b.id,
  href: featured ? "/watch" : `/watch/${b.id}`,
  home: { name: b.match.home.name, code: b.match.home.code, color: b.match.home.color, crest: b.match.home.crest },
  away: { name: b.match.away.name, code: b.match.away.code, color: b.match.away.color, crest: b.match.away.crest },
  competition: b.match.competition ?? "",
  round: b.match.round ?? "",
  date: b.match.date ?? "",
  momentCount: b.moments.length,
  durationSec: b.video.duration,
  featured,
});

/** Lists the featured final plus every currently indexed match in the store (spoiler-free). */
export async function listIndexedMatches(): Promise<IndexedMatchSummary[]> {
  const featured = toSummary(featuredBundle(), true);
  const prefix = `bundle:v${INDEX_VERSION}:`;
  const keys = await store.keys(prefix);
  const bundles = await Promise.all(
    keys.map(async (k) => {
      const id = k.slice(prefix.length);
      if (!id || id === "featured") return null;
      return loadBundle(id).catch(() => null);
    }),
  );
  const seen = new Set<string>(["featured"]);
  const extras: IndexedMatchSummary[] = [];
  for (const b of bundles) {
    if (!b || seen.has(b.id)) continue;
    seen.add(b.id);
    extras.push(toSummary(b, false));
  }
  extras.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return [featured, ...extras];
}
