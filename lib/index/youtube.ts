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
  "This YouTube channel disabled video embedding, so YouTube blocks it from playing outside youtube.com. Pick an embeddable upload below, or index this link in Match Tracker mode.";

export interface EmbedMirror {
  id: string;
  url: string;
  title: string;
  channel: string;
  duration: number | null;
  thumbnail: string;
  snippet?: string;
}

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
 * Validate that a YouTube video is public, finished (not live), <= 15 minutes long, and
 * (unless `allowUnembeddable` is set) allows external embedding.
 */
export async function checkVideo(id: string, opts?: { allowUnembeddable?: boolean }): Promise<VideoCheck> {
  const allowUnembeddable = Boolean(opts?.allowUnembeddable);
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
  const oembedBlocked = Boolean(o && (o.status === 401 || o.status === 403));
  if (oembedBlocked && !allowUnembeddable) {
    return blocked();
  }
  const meta = o?.ok ? ((await o.json().catch(() => ({}))) as { title?: string; author_name?: string }) : {};
  const out: VideoCheck = { ...base, ok: true, title: meta.title, channel: meta.author_name, embeddable: !oembedBlocked };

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
      if (!item.status.embeddable && !allowUnembeddable) {
        return blocked({ title: out.title, channel: out.channel, duration: out.duration });
      }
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
      headers: { "Accept-Language": "en", "User-Agent": BROWSER_UA, Referer: "https://rookie.hitanshu.xyz/" },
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
      out.embeddable = false;
      if (!allowUnembeddable) return blocked({ title: out.title, channel: out.channel, duration: out.duration });
    }
  }

  if (htmlBlocksEmbed(embedHtml)) {
    out.embeddable = false;
    if (!allowUnembeddable) return blocked({ title: out.title, channel: out.channel, duration: out.duration });
  }

  // When continuing in Match Tracker mode on a video whose oEmbed/watch metadata was withheld, recover title/duration via search.
  if (allowUnembeddable && (!out.title || out.duration == null)) {
    const recovered = await lookupSearchMeta(id);
    if (recovered) {
      out.title ??= recovered.title;
      out.channel ??= recovered.channel;
      if (out.duration == null && recovered.duration != null) out.duration = recovered.duration;
    }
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

/** "12:34" -> 754, "1:02:03" -> 3723. */
export function parseClockText(text: string | undefined | null): number | null {
  if (!text) return null;
  const parts = text.trim().split(":").map((p) => Number(p));
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

function readText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const o = node as { simpleText?: unknown; runs?: { text?: unknown }[] };
  if (typeof o.simpleText === "string") return o.simpleText;
  if (Array.isArray(o.runs)) return o.runs.map((r) => (typeof r?.text === "string" ? r.text : "")).join("");
  return "";
}

/** Extract videoRenderer entries from YouTube search HTML (`var ytInitialData = ...;`). */
export function parseSearchRenderers(html: string): EmbedMirror[] {
  const marker = "var ytInitialData = ";
  const start = html.indexOf(marker);
  if (start === -1) return [];
  const jsonStart = start + marker.length;
  const end = html.indexOf(";</script>", jsonStart);
  if (end === -1) return [];
  let data: unknown;
  try {
    data = JSON.parse(html.slice(jsonStart, end));
  } catch {
    return [];
  }

  const out: EmbedMirror[] = [];
  const seen = new Set<string>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object" || out.length >= 24) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.videoRenderer && typeof obj.videoRenderer === "object") {
      const v = obj.videoRenderer as Record<string, unknown>;
      const id = typeof v.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(v.videoId) ? v.videoId : null;
      if (id && !seen.has(id)) {
        seen.add(id);
        const title = readText(v.title).trim();
        const channel = (readText(v.ownerText) || readText(v.shortBylineText)).trim();
        const duration = parseClockText(readText(v.lengthText));
        const snippets = Array.isArray(v.detailedMetadataSnippets) ? v.detailedMetadataSnippets : [];
        const snippet = snippets
          .map((s) => (s && typeof s === "object" ? readText((s as { snippetText?: unknown }).snippetText) : ""))
          .filter(Boolean)
          .join(" ")
          .trim();
        if (title) {
          out.push({
            id,
            url: watchUrl(id),
            title,
            channel,
            duration,
            thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            ...(snippet ? { snippet } : {}),
          });
        }
      }
      return;
    }
    for (const val of Object.values(obj)) walk(val);
  };
  walk(data);
  return out;
}

/** Recover basic title/channel/duration for a video ID via YouTube search (works even when oEmbed returns 401/403). */
export async function lookupSearchMeta(id: string): Promise<EmbedMirror | null> {
  const html = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(id)}`, {
    headers: { "Accept-Language": "en", "User-Agent": BROWSER_UA },
    signal: AbortSignal.timeout(6000),
  })
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");
  if (!html) return null;
  return parseSearchRenderers(html).find((m) => m.id === id) ?? null;
}

const MATCHUP_RE = /\b(?:vs\.?|v)\b|\b\d{1,2}\s*[-–]\s*\d{1,2}\b/i;
const HIGHLIGHT_RE = /\b(highlights?|all goals|extended highlights|match highlights|goals & highlights)\b/i;
const JUNK_MIRROR_RE =
  /\b(reaction|reacts?|review|watch ?along|podcast|interview|press conference|analysis|tactics|explained|story of|the day\b|history|iconic moments|top \d+|best goals|compilation|all goals of|fifa ?\d{2}|ea ?fc|fc ?2[4-6]|efootball|pes ?\d{2}|career mode|simulation|predicted|fan ?cam|vlog|tunnel cam|training|skills ?(?:&|and) ?goals|tribute|documentary|mini ?movie|commentary edit|shiver|goosebumps|rewind|remember when|what if|ranking|tier list|debate|breakdown|cartoon|parody|lego|animat(?:ion|ed)|roblox|minecraft|442oons|stickman|meme|funny|sketch|comedy)\b/i;
const JUNK_CHANNEL_RE = /\b(edits?|aedits?|reactions?|gaming|games?|plays?|clips? hub|podcast|cartoon|442oons|lego|funny|builder|parody|memes?)\b/i;
const TRUSTED_CHANNEL_RE =
  /\b(sky sports|tnt sports|bt sport|nbc sports|cbs sports|golazo|espn|itv sport|bbc|bein|dazn|sony ?liv|jiocinema|optus|supersport|star sports|fox soccer|premier league|uefa|laliga|serie a|bundesliga|ligue 1|fa cup|efl|mls|champions league|liverpool fc|arsenal|chelsea|manchester united|man city|manchester city|tottenham|fc barcelona|real madrid|atletico|bayern|juventus|inter|ac milan|psg|paris saint)\b/i;

const QUERY_STOP = new Set([
  "the", "and", "for", "with", "from", "this", "that", "into", "over", "between", "against", "watch", "epic",
  "battle", "greatest", "ever", "best", "most", "amazing", "crazy", "insane", "full", "extended", "official",
  "highlights", "highlight", "match", "game", "goals", "goal", "football", "soccer", "video", "free", "live",
]);

function significantTokens(text: string): string[] {
  return [
    ...new Set(
      text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9 ]+/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !QUERY_STOP.has(w)),
    ),
  ];
}

/** Extract capitalized entity/match words from a description snippet when a video title is vague clickbait. */
function snippetMatchTerms(snippet: string | undefined): string[] {
  if (!snippet) return [];
  const matches = snippet.match(/\b(?:[A-Z][a-zA-Z]{2,}|20[12]\d)\b/g) ?? [];
  const skip = new Set(["Watch", "The", "From", "This", "That", "With", "Epic", "Highlights", "Extended", "Official", "Subscribe", "Follow", "More", "Full"]);
  return [...new Set(matches.filter((w) => !skip.has(w)))].slice(0, 8);
}

/** Clean a blocked video's title (plus description snippet if vague) into a focused match-highlight query. */
export function buildMirrorQuery(title: string, snippet?: string): string {
  const cleaned = title
    .replace(/[#@]\S+/g, " ")
    .replace(/[|•·–—?!]+/g, " ")
    .replace(/(?:\bfifa\+|\b(?:official|extended|4k|uhd|hd|1080p|60fps)\b)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  // If the title is vague clickbait without a matchup (e.g. "The Greatest World Cup FINAL Ever?"),
  // pull team/year entities from the video's description snippet so YouTube searches the actual match.
  let base = cleaned;
  if (!MATCHUP_RE.test(cleaned) && snippet) {
    const extra = snippetMatchTerms(snippet).filter((w) => !cleaned.toLowerCase().includes(w.toLowerCase()));
    if (extra.length) base = `${extra.join(" ")} ${cleaned}`.trim();
  }
  base = base.slice(0, 82).trim();
  if (!base) return "";
  return /\bhighlights?\b/i.test(base) ? base : `${base} highlights`;
}

/** Score a mirror candidate (returns -1 to reject essays, reactions, compilations, gaming, and fan edits). */
export function scoreMirrorCandidate(candidate: EmbedMirror, sourceTokens: string[]): number {
  const t = candidate.title;
  const ch = candidate.channel;
  if (!t || JUNK_MIRROR_RE.test(t) || JUNK_CHANNEL_RE.test(ch)) return -1;
  // Must actually be a highlight video, not a random commentary or clip
  if (!HIGHLIGHT_RE.test(t)) return -1;
  // Reject Shorts/tiny clips or full-length podcasts/matches > 15m
  if (candidate.duration == null || candidate.duration < 90 || candidate.duration > MAX_SECONDS) return -1;

  const hasMatchup = MATCHUP_RE.test(t);
  const candTokens = new Set(significantTokens(t));
  const overlap = sourceTokens.filter((w) => candTokens.has(w)).length;
  // Require either an explicit matchup ("X vs Y" / score) or strong term overlap with the original match
  if (!hasMatchup && overlap < 2) return -1;
  if (sourceTokens.length >= 2 && overlap < 1) return -1;

  let score = 15;
  if (hasMatchup) score += 20;
  if (TRUSTED_CHANNEL_RE.test(ch)) score += 35;
  if (candidate.duration >= 150 && candidate.duration <= 870) score += 10;
  score += Math.min(24, overlap * 8);
  return score;
}

/** Verify whether a candidate YouTube video is actually playable in an external embed. */
async function isEmbedPlayable(id: string): Promise<boolean> {
  const [oOk, embedHtml] = await Promise.all([
    fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`, {
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => r.ok)
      .catch(() => false),
    fetch(embedUrl(id), {
      headers: { "Accept-Language": "en", "User-Agent": BROWSER_UA, Referer: "https://rookie.hitanshu.xyz/" },
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => (r.ok ? r.text() : ""))
      .catch(() => ""),
  ]);
  if (!oOk || !embedHtml || htmlBlocksEmbed(embedHtml)) return false;
  return /playableInEmbed\\?"\s*:\s*true/.test(embedHtml) || /previewPlayabilityStatus\\?"\s*:\s*\{\s*\\?"status\\?"\s*:\s*\\?"OK\\?"/.test(embedHtml);
}

/**
 * Find verified embeddable YouTube match highlights matching an embed-blocked video.
 * Strictly filters out essays, reactions, compilations, gaming, and fan edits; returns [] if no legit mirror exists.
 */
export async function findEmbeddableMirrors(
  knownTitle: string | undefined,
  excludeId: string,
  maxResults = 3,
): Promise<{ videoTitle?: string; mirrors: EmbedMirror[] }> {
  let title = knownTitle?.trim();
  let snippet: string | undefined;
  // Recover title (and description snippet when title is missing or vague clickbait without a matchup)
  if (!title || !MATCHUP_RE.test(title)) {
    const recovered = await lookupSearchMeta(excludeId);
    if (recovered) {
      title ||= recovered.title;
      snippet = recovered.snippet;
    }
  }
  if (!title) return { mirrors: [] };

  const query = buildMirrorQuery(title, snippet);
  if (!query) return { videoTitle: title, mirrors: [] };

  const html = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
    headers: { "Accept-Language": "en", "User-Agent": BROWSER_UA },
    signal: AbortSignal.timeout(7000),
  })
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");
  if (!html) return { videoTitle: title, mirrors: [] };

  const sourceTokens = significantTokens(`${title} ${snippet ?? ""}`);
  const ranked = parseSearchRenderers(html)
    .filter((m) => m.id !== excludeId)
    .map((m) => ({ m, score: scoreMirrorCandidate(m, sourceTokens) }))
    .filter((x) => x.score >= 30)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((x) => x.m);

  if (!ranked.length) return { videoTitle: title, mirrors: [] };

  const checks = await Promise.all(ranked.map(async (c) => ((await isEmbedPlayable(c.id)) ? c : null)));
  const mirrors = checks
    .filter((c): c is EmbedMirror => c !== null)
    .slice(0, maxResults)
    .map(({ snippet: _s, ...rest }) => rest);
  return { videoTitle: title, mirrors };
}

/** PT12M34S -> 754 */
export function isoSeconds(iso: string): number | null {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  return m ? Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : null;
}
