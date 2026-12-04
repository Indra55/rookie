import type { Match } from "./match";
import type { MatchTime, Segment } from "./types";

const PERIOD_END: Record<number, number> = { 1: 2700, 2: 5400, 3: 6300, 4: 7200 };
export const PERIOD_START: Record<number, number> = { 1: 0, 2: 2700, 3: 5400, 4: 6300, 5: 7200 };

export function segmentAt(videoT: number, segs: Segment[]): Segment {
  let lo = 0, hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (segs[mid].videoStart <= videoT) lo = mid;
    else hi = mid - 1;
  }
  return segs[lo];
}

export function videoToMatch(mx: Match, videoT: number): MatchTime {
  const s = segmentAt(videoT, mx.segments);
  if (!s) return { videoT, period: 1, clock: 0, matchT: 0, kind: "intro" };
  const clock = s.kind === "live" ? Math.min(s.clockStart + Math.max(0, videoT - s.videoStart), s.clockEnd) : s.clockEnd;
  return { videoT, period: s.period, clock, matchT: mx.toMatchT(s.period, clock), kind: s.kind };
}

/** Where in the video is this match second? null means the highlight cut it out. */
export function matchToVideo(mx: Match, matchT: number): number | null {
  for (const s of mx.segments) {
    if (s.kind !== "live") continue;
    const a = mx.toMatchT(s.period, s.clockStart), b = mx.toMatchT(s.period, s.clockEnd);
    if (matchT >= a && matchT <= b) return s.videoStart + (matchT - a);
  }
  return null;
}

/** Where to put the video for a match second: there if the clip shows it, else the next bit of play it does show. */
export function videoFor(mx: Match, matchT: number): number {
  const exact = matchToVideo(mx, matchT);
  if (exact != null) return exact;
  const live = mx.segments.filter((s) => s.kind === "live");
  const next = live.find((s) => mx.toMatchT(s.period, s.clockStart) >= matchT);
  if (next) return next.videoStart;
  return live.at(-1)?.videoEnd ?? 0;
}

/** Offset used for periods a match never reached, so no match second can fall in them. */
export const UNREACHED = 1e7;

/** The period a match second falls in. */
export function periodAt(mx: Match, matchT: number): number {
  return [5, 4, 3, 2, 1].find((p) => matchT >= mx.toMatchT(p, PERIOD_START[p])) ?? 1;
}

/** 23', 45+2', 90+6', Pens */
export function minuteLabel(period: number, clock: number): string {
  if (period === 5) return "Pens";
  const end = PERIOD_END[period];
  if (clock >= end) return `${end / 60}+${Math.floor((clock - end) / 60) + 1}'`;
  return `${Math.floor(clock / 60) + 1}'`;
}

export function clockLabel(period: number, clock: number): string {
  if (period === 5) return "PENS";
  const f = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const end = PERIOD_END[period];
  return clock > end ? `${f(end)} +${f(clock - end)}` : f(clock);
}
export const periodName = (p: number) => ["", "1st half", "2nd half", "Extra time 1", "Extra time 2", "Shootout"][p];

/**
 * A broadcast clock string -> seconds on the clock plus what it tells us about the period.
 * Handles "23:14", "45+2", "45:00 +2:13", "90+4'", "105:00", "1:02:10" (rare hour format), and clocks that keep
 * running through added time with the announced minutes beside them ("51:19 +9" is first-half added time).
 * Null for anything else.
 */
export function parseClock(raw: string): { clock: number; stoppageOf: number | null } | null {
  const s = raw.trim().replace(/[’'′]/g, "").replace(/\s+/g, " ");
  const mmss = (t: string) => {
    const m = /^(\d{1,3})(?::(\d{2}))?$/.exec(t);
    if (!m) return null;
    const sec = m[2] ? Number(m[2]) : 0;
    return sec < 60 ? Number(m[1]) * 60 + sec : null;
  };
  const plus = /^(\d{1,3}(?::\d{2})?)\s*\+\s*(\d{1,2}(?::\d{2})?)$/.exec(s);
  if (plus) {
    const base = mmss(plus[1]), add = plus[2].includes(":") ? mmss(plus[2]) : Number(plus[2]) * 60;
    if (base == null || add == null) return null;
    if (![2700, 5400, 6300, 7200].includes(base)) {
      // a running clock past the end of a period, with the added minutes announced: "51:19 +9", "95:15 +8"
      const end = [7200, 6300, 5400, 2700].find((e) => base > e && base - e <= add + 5 * 60);
      return end && !plus[2].includes(":") ? { clock: base, stoppageOf: end } : null;
    }
    // "45+2" means the 2nd added minute is running: 45:00 + 1:xx. With seconds it is exact.
    const extra = plus[2].includes(":") ? add : Math.max(0, add - 60) + 30;
    return { clock: base + extra, stoppageOf: base };
  }
  const hms = /^(\d):(\d{2}):(\d{2})$/.exec(s);
  if (hms) { const c = Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]); return c <= 130 * 60 ? { clock: c, stoppageOf: null } : null; }
  const c = mmss(s);
  if (c == null || c > 130 * 60) return null;
  return { clock: c, stoppageOf: null };
}

/** Which period a broadcast clock reading belongs to. */
export function periodOfClock(clock: number, stoppageOf: number | null): number {
  if (stoppageOf != null) return { 2700: 1, 5400: 2, 6300: 3, 7200: 4 }[stoppageOf] ?? 1;
  if (clock < 2700) return 1;
  if (clock < 5400) return 2;
  return clock < 6300 ? 3 : 4;
}
