import { parseClock, periodOfClock } from "../clock";
import type { Segment } from "../types";

/**
 * Same idea as scripts/build_segments.py, fed with Gemini's clock samples instead of OCR:
 * inside one cut the clock gains a second per second of video, so (clock - videoT) is constant.
 * Each run of samples sharing that offset is live play; gaps between runs are replays, close-ups and cuts.
 *
 * Samples are sparse (about every 5 s) and read by a model, so the tolerances are looser than for OCR,
 * and a run that goes back in time is a replay that happened to show the clock.
 */
export interface ClockSample { videoT: number; clock: string }
interface Read { videoT: number; clock: number; period: number }

const HALF_STEP = 2.5; // half the sampling interval: how far a run reaches past its first and last sample
const SAME_OFFSET = 4; // seconds of disagreement allowed inside one run
const MAX_GAP = 14; // a longer gap without a reading ends the run

/**
 * Whether the match went to extra time decides what "95:12" means: second-half stoppage or extra time.
 * Callers pass what the fixture says; without one, only clear evidence counts (a reading past 105:00,
 * a 105+ or 120+ marker, or a shootout).
 */
export function wentToExtraTime(samples: ClockSample[], shootoutKicks: number[] = []): boolean {
  if (shootoutKicks.length) return true;
  return samples.some((s) => { const c = parseClock(s.clock); return !!c && (c.clock >= 6300 || c.stoppageOf === 6300 || c.stoppageOf === 7200); });
}

/** periodOfClock, with readings from 90:00 on kept in the second half when there was no extra time. */
export const periodFor = (clock: number, stoppageOf: number | null, extraTime: boolean) =>
  !extraTime && stoppageOf == null && clock >= 5400 ? 2 : periodOfClock(clock, stoppageOf);

export function buildSegments(samples: ClockSample[], duration: number, shootoutKicks: number[] = [], extraTime = wentToExtraTime(samples, shootoutKicks)): Segment[] {
  const reads: Read[] = [];
  const stoppage: Read[] = [];
  for (const s of [...samples].sort((a, b) => a.videoT - b.videoT)) {
    const c = parseClock(s.clock);
    if (!c) continue;
    const r = { videoT: s.videoT, clock: c.clock, period: periodFor(c.clock, c.stoppageOf, extraTime) };
    reads.push(r);
    if (c.stoppageOf != null) stoppage.push(r);
  }
  // "51:21" read a few seconds after "51:19 +9" is the same added time, not the second half
  for (const r of reads) {
    const near = stoppage.find((x) => x !== r && Math.abs(x.videoT - r.videoT) <= 30 && Math.abs((x.clock - x.videoT) - (r.clock - r.videoT)) <= SAME_OFFSET);
    if (near) r.period = near.period;
  }

  const runs: Read[][] = [];
  const fits = (run: Read[], r: Read | undefined) => {
    if (!r) return false;
    const off = median(run.map((x) => x.clock - x.videoT));
    return Math.abs(r.clock - r.videoT - off) <= SAME_OFFSET && r.videoT - run.at(-1)!.videoT <= MAX_GAP && r.period === run[0].period;
  };
  reads.forEach((r, i) => {
    const prev = runs.at(-1);
    if (prev && fits(prev, r)) { prev.push(r); return; }
    // one odd reading with the run carrying on straight after it is a misread, not a cut
    if (prev && fits(prev, reads[i + 1])) return;
    runs.push([r]);
  });

  // Highlights run in match order. A run that goes back in time is a replay with the clock on screen;
  // a period that goes backwards is a misread. Neither is live play.
  type Live = Segment & { reads: number };
  const live: Live[] = [];
  let maxT = -Infinity, maxPeriod = 1;
  for (const run of runs) {
    const off = median(run.map((x) => x.clock - x.videoT));
    const period = run[0].period;
    const startClock = run[0].clock;
    const backwards = period < maxPeriod || (period === maxPeriod && startClock < maxT - 5);
    if (backwards) continue;
    // a lone reading that jumps far ahead of everything around it is more likely a misread than a cut
    if (run.length === 1 && reads.length >= 6 && live.length && startClock - maxT > 40 * 60 && period === maxPeriod) continue;
    const prevEnd = live.at(-1)?.videoEnd ?? 0;
    const start = Math.max(prevEnd, run[0].videoT - HALF_STEP, 0);
    const end = Math.min(duration, run.at(-1)!.videoT + HALF_STEP);
    if (end - start < 0.5) continue;
    live.push({ id: "", kind: "live", period, videoStart: round(start), videoEnd: round(end), clockStart: round(start + off), clockEnd: round(end + off), reads: run.length });
    maxT = end + off; maxPeriod = period;
  }
  // trim overlaps: a later run starts where the earlier one ends
  for (let i = 1; i < live.length; i++) if (live[i].videoStart < live[i - 1].videoEnd) live[i - 1].videoEnd = live[i].videoStart;

  const segs: Segment[] = [];
  let cursor = 0;
  for (const s of [...live, null]) {
    const stop = s ? s.videoStart : duration;
    if (stop - cursor > 0.01) {
      const last = segs.at(-1);
      segs.push({ id: "", videoStart: round(cursor), videoEnd: round(stop), kind: last ? "replay" : "intro",
        period: last?.period ?? 1, clockStart: last?.clockEnd ?? 0, clockEnd: last?.clockEnd ?? 0 });
    }
    if (s) { const { reads: _r, ...seg } = s; void _r; segs.push(seg); cursor = s.videoEnd; }
  }

  // The shootout has no clock. Like the featured overrides: one live period-5 segment from just before the
  // first kick, on a synthetic clock from 120:00, replacing whatever it overlaps.
  if (shootoutKicks.length) {
    const from = Math.max(0, Math.min(...shootoutKicks) - 15), to = Math.min(duration, Math.max(...shootoutKicks) + 3);
    const kept = segs.filter((s) => s.videoEnd <= from).concat(segs.filter((s) => s.videoStart < from && s.videoEnd > from).map((s) => ({ ...s, videoEnd: from })));
    const uniq = [...new Map(kept.map((s) => [s.videoStart, s])).values()].sort((a, b) => a.videoStart - b.videoStart);
    uniq.push({ id: "", kind: "live", period: 5, videoStart: round(from), videoEnd: round(to), clockStart: 7200, clockEnd: round(7200 + to - from) });
    if (duration - to > 0.01) uniq.push({ id: "", kind: "post", period: 5, videoStart: round(to), videoEnd: round(duration), clockStart: round(7200 + to - from), clockEnd: round(7200 + to - from) });
    segs.splice(0, segs.length, ...uniq);
  }
  if (!segs.length) segs.push({ id: "", kind: "intro", period: 1, videoStart: 0, videoEnd: round(duration), clockStart: 0, clockEnd: 0 });
  return segs.map((s, i) => ({ ...s, id: `s${String(i).padStart(2, "0")}` }));
}

const round = (n: number) => Math.round(n * 100) / 100;
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
