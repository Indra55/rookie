import { z } from "zod";
import { KIT_PATTERNS } from "../bundle";

/** What Gemini is asked to log. Mirrors the plan's GeminiIndex; points are {x, y} because tuples don't survive JSON Schema subsets. */
export const GEMINI_TYPES = [
  "goal", "disallowed_goal", "offside", "yellow_card", "red_card", "penalty_awarded", "penalty_kick",
  "shootout_kick", "var_check", "big_chance", "big_save", "substitution",
] as const;
export type GeminiType = (typeof GEMINI_TYPES)[number];

const Pt = z.object({ x: z.number(), y: z.number() });
const KitSchema = z.object({
  colors: z.array(z.string()).describe("1 to 3 hex colours of the shirt, main colour first, like #a50044"),
  pattern: z.enum(KIT_PATTERNS).describe("solid, stripes (vertical), hoops (horizontal), halves (left/right), sash (diagonal stripe), band (one vertical band down the middle), hband (one horizontal band across the chest), diagonal (split corner to corner)"),
});
export const GeminiMoment = z.object({
  videoT: z.number().describe("seconds from the start of the video when the decisive action happens"),
  clock: z.string().optional().describe("the broadcast match clock exactly as shown, if visible"),
  type: z.enum(GEMINI_TYPES),
  team: z.enum(["home", "away"]).optional(),
  player: z.string().optional().describe("only if clearly shown on screen or said by the commentator"),
  outcome: z.enum(["scored", "saved", "missed"]).optional().describe("penalty and shootout kicks only"),
  description: z.string(),
  confidence: z.number(),
  isReplay: z.boolean().optional(),
  replayOf: z.number().optional().describe("videoT of the original moment, for replays"),
  positions: z.object({ attacker: Pt.optional(), lastDefender: Pt.optional(), ball: Pt.optional() }).optional(),
});
export const GeminiIndex = z.object({
  video: z.object({ durationSeconds: z.number() }),
  match: z.object({
    home: z.string(), away: z.string(),
    competition: z.string().optional(),
    finalScore: z.string().optional().describe("home-away, as shown at the end, e.g. 2-1 or 1-1 (4-3 pens)"),
    colors: z.object({ home: z.string(), away: z.string() }),
    kits: z.object({ home: KitSchema, away: KitSchema }).optional(),
  }),
  clockSamples: z.array(z.object({ videoT: z.number(), clock: z.string() })),
  moments: z.array(GeminiMoment),
});
export type GeminiIndex = z.infer<typeof GeminiIndex>;
export type GeminiMoment = z.infer<typeof GeminiMoment>;

/**
 * What Gemini actually writes. Positions in the video are "MM:SS" strings, not seconds: measured on a
 * 4-minute highlight against the OCR'd broadcast clock, asking for seconds put moments a median 40 s
 * (up to 120 s) off, drifting as the video went on; asking for MM:SS put them within a second.
 * fromWire() turns them into the seconds the rest of the code uses.
 */
const At = z.string().describe("position in the video as MM:SS, for example 01:27");
const WireMoment = GeminiMoment.omit({ videoT: true, replayOf: true }).extend({
  at: At.describe("MM:SS position in the video when the decisive action happens (ball struck, flag up, card shown)"),
  replayOf: z.string().optional().describe("MM:SS of the original moment, for replays"),
});
export const WireIndex = GeminiIndex.omit({ clockSamples: true, moments: true, video: true }).extend({
  clockSamples: z.array(z.object({ at: At, clock: z.string() })),
  moments: z.array(WireMoment),
});
export type WireIndex = z.infer<typeof WireIndex>;

/** "01:27" -> 87, "1:02:03" -> 3723, "87" -> 87. NaN for anything else. */
export function mmss(s: string | number): number {
  if (typeof s === "number") return s;
  const p = s.trim().replace(/^(\d+(?:\.\d+)?)s$/, "$1").split(":");
  if (!p.length || p.length > 3 || p.some((x) => !/^\d+(\.\d+)?$/.test(x))) return NaN;
  return p.reduce((acc, x) => acc * 60 + Number(x), 0);
}

/** Gemini's MM:SS answer -> GeminiIndex in seconds. Entries whose position doesn't parse are dropped. */
export function fromWire(w: WireIndex, duration: number): GeminiIndex {
  return {
    video: { durationSeconds: duration },
    match: w.match,
    clockSamples: w.clockSamples.map((c) => ({ videoT: mmss(c.at), clock: c.clock })).filter((c) => Number.isFinite(c.videoT)),
    moments: w.moments.flatMap(({ at, replayOf, ...m }) => {
      const videoT = mmss(at);
      if (!Number.isFinite(videoT)) return [];
      const r = replayOf != null ? mmss(replayOf) : undefined;
      return [{ ...m, videoT, ...(r != null && Number.isFinite(r) ? { replayOf: r } : {}) }];
    }),
  };
}

export const geminiJsonSchema = (() => {
  const s = z.toJSONSchema(WireIndex, { target: "draft-2020-12" }) as Record<string, unknown>;
  delete s.$schema;
  return s;
})();

export const GEMINI_PROMPT = [
  "You are logging a football highlight video. Return JSON only, matching the schema.",
  "1. Identify the match from the on-screen scoreboard, graphics and title: home team (the team named first on the scoreboard), away team, competition if shown, final score if shown (home-away), and the main kit colour of each team as a hex value like #c8102e. Also describe each team's shirt as kits: its colours (main first) and its pattern.",
  "2. Every 5 seconds or so where the broadcast match clock is visible, record { at: the position in the video as MM:SS, clock exactly as shown }. Copy the clock text exactly, including stoppage time such as 45+2 or 90:00 +3:12.",
  "3. Log every key moment: goal, disallowed goal, offside, yellow card, red card, penalty awarded, penalty kick, shootout kick, VAR check, big chance missed, big save, substitution. For each: at, the position in the video as MM:SS when the ball is struck, the flag goes up or the card is shown; clock if visible, type, team (home or away), player name only if clearly shown or said, outcome for penalty and shootout kicks, a one-line factual description, and confidence from 0 to 1.",
  "4. For offside, goal and penalty moments only, if you can see it clearly: approximate positions on a 120 x 80 pitch where the attacking team goes left to right (x 0 is their own goal line, x 120 the goal they attack, y 0 to 80 across), for the attacker, the last defender and the ball at the moment the ball is played. Otherwise leave positions out.",
  "Do not guess names or events you cannot see. Replays: set isReplay true and replayOf to the MM:SS of the original moment, and do not log a replay as a new moment.",
  "Every position in the video is MM:SS from the start of the video (01:27 means 1 minute 27 seconds in), never seconds.",
  "Do not use em dashes.",
].join("\n");

const dist = (a: GeminiMoment, b: GeminiMoment) => Math.abs(a.videoT - b.videoT);

/**
 * Sanity checks: drop anything past the end of the video, anything under 0.5 confidence, replays of moments
 * already logged, and repeats of the same type within 8 seconds (keeping the more confident one).
 */
export function sanitize(g: GeminiIndex, duration: number): GeminiIndex {
  const inVideo = (t: number) => Number.isFinite(t) && t >= 0 && t <= duration + 1;
  // a second of slack for rounding, then clamped so nothing sits past the last frame
  let ms = g.moments.filter((m) => inVideo(m.videoT) && m.confidence >= 0.5).map((m) => ({ ...m, videoT: Math.min(m.videoT, duration) }));
  // a replay only counts when its original wasn't logged: then it stands in for it, at the original time
  const originals = ms.filter((m) => !m.isReplay);
  ms = [
    ...originals,
    ...ms.filter((m) => m.isReplay && m.replayOf != null && inVideo(m.replayOf)
      && !originals.some((o) => o.type === m.type && Math.abs(o.videoT - m.replayOf!) <= 8))
      .map((m) => ({ ...m, videoT: m.replayOf!, isReplay: false, clock: undefined })),
  ].sort((a, b) => a.videoT - b.videoT);
  const kept: GeminiMoment[] = [];
  for (const m of ms) {
    const twin = kept.findIndex((k) => k.type === m.type && dist(k, m) <= 8 && (m.type !== "shootout_kick" || k.team === m.team));
    if (twin < 0) kept.push(m);
    else if (m.confidence > kept[twin].confidence) kept[twin] = m;
  }
  const samples = g.clockSamples.filter((s) => inVideo(s.videoT)).sort((a, b) => a.videoT - b.videoT);
  return { ...g, clockSamples: samples, moments: kept };
}

/** "2-1", "2 - 1", "1-1 (4-3 pens)" -> [2, 1]. Null when there is no score. */
export function parseScore(s?: string): [number, number] | null {
  const m = /(\d{1,2})\s*[-–:]\s*(\d{1,2})/.exec(s ?? "");
  return m ? [Number(m[1]), Number(m[2])] : null;
}
