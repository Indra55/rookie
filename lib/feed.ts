import { videoToMatch } from "./clock";
import type { Match } from "./match";
import { stateAt } from "./state";
import type { MatchState, MatchTime, Moment } from "./types";

/**
 * Where match events come from. The rest of the app only knows this interface.
 *
 * Today: HighlightSource, a highlight video whose on-screen clock was mapped to StatsBomb events.
 * Live:  a LiveFeedSource (Opta, Sportradar or Dream11's own feed) would implement the same two methods,
 *        push moments as they arrive over a socket, and nothing outside this file would change.
 */
export interface DataSource {
  subscribe(cb: (moment: Moment | null, state: MatchState) => void): () => void;
  now(): MatchTime;
}

export interface FeedEntry { kind: "moment" | "gap"; id: string; moment?: Moment; gap?: Moment[]; minutes?: number; at: number }

export class HighlightSource implements DataSource {
  private subs = new Set<(m: Moment | null, s: MatchState) => void>();
  private lastT = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private mx: Match, private videoTime: () => number, private everyMs = 250) {}

  now(): MatchTime { return videoToMatch(this.mx, this.videoTime()); }

  subscribe(cb: (m: Moment | null, s: MatchState) => void) {
    this.subs.add(cb);
    this.timer ??= setInterval(() => this.tick(), this.everyMs);
    return () => {
      this.subs.delete(cb);
      if (!this.subs.size && this.timer) { clearInterval(this.timer); this.timer = null; }
    };
  }

  private tick() {
    const t = this.videoTime(), now = videoToMatch(this.mx, t);
    const state = stateAt(this.mx, now);
    // Only natural playback announces a moment. A seek just lands on the right state.
    const played = t > this.lastT && t - this.lastT < 3;
    const fresh = played ? this.mx.moments.filter((m) => m.videoT != null && m.videoT > this.lastT && m.videoT <= t) : [];
    this.lastT = t;
    if (fresh.length) for (const m of fresh) this.subs.forEach((s) => s(m, state));
    else this.subs.forEach((s) => s(null, state));
  }
}

/**
 * The feed for a point in the video, oldest first. Built from scratch each time, so seeking
 * back and forth can never duplicate a card. Moments the edit skipped collapse into one gap entry.
 */
export function buildFeed(mx: Match, videoT: number): FeedEntry[] {
  const out: FeedEntry[] = [];
  const nowT = videoToMatch(mx, videoT).matchT;
  const shown = mx.moments.filter((m) => m.videoT != null && m.videoT <= videoT);
  const lastShownT = shown.at(-1)?.matchT ?? 0;
  let gap: Moment[] = [], gapFrom = 0;
  const flush = (until: number) => {
    if (gap.length) out.push({ kind: "gap", id: `gap-${gap[0].id}`, gap, minutes: Math.max(1, Math.round((until - gapFrom) / 60)), at: until });
    gap = [];
  };
  for (const m of mx.moments) {
    if (m.videoT != null) {
      if (m.videoT > videoT) { if (m.matchT > nowT) break; continue; }
      flush(m.matchT);
      out.push({ kind: "moment", id: m.id, moment: m, at: m.matchT });
      gapFrom = m.matchT;
    } else if (m.matchT <= nowT || m.matchT < lastShownT) gap.push(m);
  }
  flush(nowT);
  return out;
}
