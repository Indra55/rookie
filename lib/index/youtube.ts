/** youtube.com/watch?v=, youtu.be/, youtube.com/shorts/, m. and music. hosts, /embed/ and /live/. Null for anything else. */
export function youtubeId(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  const ok = (id: string | null | undefined) => (id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null);
  if (host === "youtu.be") return ok(u.pathname.split("/")[1]);
  if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
  if (u.pathname === "/watch") return ok(u.searchParams.get("v"));
  const m = /^\/(shorts|embed|live|v)\/([^/?#]+)/.exec(u.pathname);
  return m ? ok(m[2]) : null;
}

export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const MAX_SECONDS = 15 * 60;

export interface VideoCheck { ok: boolean; reason?: string; title?: string; channel?: string; duration: number | null; embeddable: boolean }

/**
 * Is the video public, and how long is it? oEmbed answers "public?" without a key. Length comes from the
 * Data API when YOUTUBE_API_KEY is set, else from the watch page, else stays null and Gemini's own answer
 * decides (with the video capped at 15 minutes on the way in).
 */
export async function checkVideo(id: string): Promise<VideoCheck> {
  const base = { duration: null as number | null, embeddable: true };
  const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (o && (o.status === 404 || o.status === 400)) return { ...base, ok: false, reason: "That video is private, deleted or doesn't exist. Try a public highlight." };
  const meta = o?.ok ? ((await o.json().catch(() => ({}))) as { title?: string; author_name?: string }) : {};
  // 401: exists and is public, but the owner blocks embedding. Gemini can still watch it; the page falls back to the match tracker.
  const embeddable = !(o && (o.status === 401 || o.status === 403));
  const out: VideoCheck = { ...base, ok: true, title: meta.title, channel: meta.author_name, embeddable };

  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status,snippet&id=${id}&key=${key}`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    const item = r?.ok ? ((await r.json()) as { items?: { contentDetails: { duration: string }; status: { privacyStatus: string; embeddable: boolean }; snippet: { title: string; channelTitle: string } }[] }).items?.[0] : undefined;
    if (r?.ok && !item) return { ...out, ok: false, reason: "That video is private, deleted or doesn't exist. Try a public highlight." };
    if (item) {
      if (item.status.privacyStatus !== "public") return { ...out, ok: false, reason: "That video isn't public. The AI can only watch public videos." };
      out.duration = isoSeconds(item.contentDetails.duration);
      out.embeddable = item.status.embeddable;
      out.title ??= item.snippet.title; out.channel ??= item.snippet.channelTitle;
    }
  }
  if (out.duration == null) {
    const page = await fetch(watchUrl(id), { headers: { "Accept-Language": "en", "User-Agent": "Mozilla/5.0 (compatible; RookieIndexer/1.0)" }, signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
    const len = /"lengthSeconds":"(\d+)"/.exec(page)?.[1];
    if (len) out.duration = Number(len);
    if (/"isUnlisted":true/.test(page)) return { ...out, ok: false, reason: "That video is unlisted. The AI can only watch public videos." };
    if (/"isLiveContent":true/.test(page) && /"isLive":true/.test(page)) return { ...out, ok: false, reason: "That's a live stream. Paste a finished highlight instead." };
  }
  if (out.duration != null && out.duration > MAX_SECONDS) return { ...out, ok: false, reason: `That video is ${Math.round(out.duration / 60)} minutes long. Rookie takes highlights up to 15 minutes.` };
  return out;
}

/** PT12M34S -> 754 */
export function isoSeconds(iso: string): number | null {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  return m ? Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : null;
}
