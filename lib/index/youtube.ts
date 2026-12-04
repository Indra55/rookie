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
export const embedUrl = (id: string) => `https://www.youtube.com/embed/${id}`;
export const MAX_SECONDS = 15 * 60;

export const EMBED_DISABLED_REASON =
  "This YouTube channel disabled video embedding, so YouTube blocks it from playing outside youtube.com. Paste another upload of the highlight from a channel that allows embeds.";

export interface VideoCheck {
  ok: boolean;
  reason?: string;
  code?: "EMBED_DISABLED";
  title?: string;
  channel?: string;
  duration: number | null;
  embeddable: boolean;
}

/** Detect YouTube embed-disabled signals in /watch or /embed HTML (including JSON-escaped embedded_player_response). */
export function htmlBlocksEmbed(html: string): boolean {
  if (!html) return false;
  return (
    /playableInEmbed\\?"\s*:\s*false/.test(html) ||
    /previewPlayabilityStatus\\?"\s*:\s*\{\s*\\?"status\\?"\s*:\s*\\?"(UNPLAYABLE|ERROR|LOGIN_REQUIRED)\\?"/.test(html) ||
    /EMBEDDING_DISABLED/.test(html) ||
    /Playback on other websites has been disabled/i.test(html)
  );
}

const BROWSER_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

/**
 * Validate that a YouTube video is public, embeddable (rejected upfront if the channel disabled embedding),
 * finished (not live), and <= 15 minutes long.
 */
export async function checkVideo(id: string): Promise<VideoCheck> {
  const base = { duration: null as number | null, embeddable: true };
  const blocked = (extra: Partial<VideoCheck> = {}): VideoCheck => ({
    ...base,
    ...extra,
    ok: false,
    embeddable: false,
    code: "EMBED_DISABLED",
    reason: EMBED_DISABLED_REASON,
  });

  // 1. oEmbed check (no API key needed): 404/400 = private/missing, 401/403 = owner disabled embedding
  const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`, {
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (o && (o.status === 404 || o.status === 400)) {
    return { ...base, ok: false, reason: "That video is private, deleted or doesn't exist. Try a public highlight." };
  }
  if (o && (o.status === 401 || o.status === 403)) {
    return blocked();
  }
  const meta = o?.ok ? ((await o.json().catch(() => ({}))) as { title?: string; author_name?: string }) : {};
  const out: VideoCheck = { ...base, ok: true, title: meta.title, channel: meta.author_name, embeddable: true };

  // 2. YouTube Data API (authoritative embeddable + duration + privacy check when YOUTUBE_API_KEY is configured)
  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    const r = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status,snippet&id=${id}&key=${key}`,
      { signal: AbortSignal.timeout(8000) },
    ).catch(() => null);
    const item = r?.ok
      ? ((await r.json()) as {
          items?: {
            contentDetails: { duration: string };
            status: { privacyStatus: string; embeddable: boolean };
            snippet: { title: string; channelTitle: string };
          }[];
        }).items?.[0]
      : undefined;
    if (r?.ok && !item) return { ...out, ok: false, reason: "That video is private, deleted or doesn't exist. Try a public highlight." };
    if (item) {
      if (item.status.privacyStatus !== "public") {
        return { ...out, ok: false, reason: "That video isn't public. Rookie can only index public highlights." };
      }
      out.title ??= item.snippet.title;
      out.channel ??= item.snippet.channelTitle;
      out.duration = isoSeconds(item.contentDetails.duration);
      out.embeddable = item.status.embeddable;
      if (!item.status.embeddable) return blocked({ title: out.title, channel: out.channel, duration: out.duration });
    }
  }

  // 3. Always probe /watch + /embed pages in parallel to catch rights-holder / channel embed blocks
  //    that oEmbed occasionally misses (and extract duration/live/unlisted flags when Data API isn't set).
  const [watchHtml, embedHtml] = await Promise.all([
    fetch(watchUrl(id), {
      headers: { "Accept-Language": "en", "User-Agent": BROWSER_UA },
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? r.text() : ""))
      .catch(() => ""),
    fetch(embedUrl(id), {
      headers: { "Accept-Language": "en", "User-Agent": BROWSER_UA, Referer: "https://rookie.football/" },
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? r.text() : ""))
      .catch(() => ""),
  ]);

  if (watchHtml) {
    if (out.duration == null) {
      const len = /"lengthSeconds":"(\d+)"/.exec(watchHtml)?.[1];
      if (len) out.duration = Number(len);
    }
    if (/"isUnlisted":true/.test(watchHtml)) {
      return { ...out, ok: false, reason: "That video is unlisted. Rookie can only index public highlights." };
    }
    if (/"isLiveContent":true/.test(watchHtml) && /"isLive":true/.test(watchHtml)) {
      return { ...out, ok: false, reason: "That's a live stream. Paste a finished highlight instead." };
    }
    if (htmlBlocksEmbed(watchHtml)) {
      return blocked({ title: out.title, channel: out.channel, duration: out.duration });
    }
  }

  if (htmlBlocksEmbed(embedHtml)) {
    return blocked({ title: out.title, channel: out.channel, duration: out.duration });
  }

  if (out.duration != null && out.duration > MAX_SECONDS) {
    return {
      ...out,
      ok: false,
      reason: `That video is ${Math.round(out.duration / 60)} minutes long. Rookie takes highlights up to 15 minutes.`,
    };
  }
  return out;
}

/** PT12M34S -> 754 */
export function isoSeconds(iso: string): number | null {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  return m ? Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : null;
}
