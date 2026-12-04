/**
 * Rebuild indexed matches from what is already cached (Gemini's answer, API-Football responses), so a change
 * to merge or build reaches matches indexed before it, without paying for Gemini or API requests again.
 * Refuses to touch the network: a match whose answers aren't all cached is skipped.
 *
 *   npx tsx --conditions=react-server scripts/reindex_cached.ts yt-AfpItQBKl04 [yt-...]
 *   (with KV_REST_API_URL / KV_REST_API_TOKEN set it works on the production store)
 */
import { indexVideo } from "@/lib/index/build";
import { loadBundle, saveBundle } from "@/lib/load";

async function main() {
  const ids = process.argv.slice(2);
  if (!ids.length) throw new Error("usage: reindex_cached.ts yt-<videoId> ...");
  // any request that leaves the machine means something wasn't cached: stop rather than spend quota
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (/upstash|kv\./.test(url)) return real(input, init);
    throw new Error(`not cached: ${url.split("?")[0]}`);
  }) as typeof fetch;
  for (const id of ids) {
    const old = await loadBundle(id);
    if (!old || !id.startsWith("yt-")) { console.warn(`${id}: no indexed bundle`); continue; }
    try {
      const b = await indexVideo(id.slice(3), { ok: true, title: old.video.title, duration: old.video.duration, embeddable: true }, async () => {});
      await saveBundle(b);
      const reasons = b.moments.filter((m) => m.type === "card" && m.reason).length;
      console.log(`${id}: rebuilt. venue ${b.match.venue?.name ?? "-"}, referee ${b.match.referee ?? "-"}, ${reasons} card reasons`);
    } catch (e) { console.warn(`${id}: skipped (${(e as Error).message})`); }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
