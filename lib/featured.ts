import events from "@/data/events.min.json";
import frames from "@/data/freeze_frames.json";
import jargon from "@/data/jargon.json";
import lineups from "@/data/lineups.json";
import match from "@/data/match.json";
import moments from "@/data/moments.json";
import bios from "@/data/players.json";
import photos from "@/data/photos.json";
import segments from "@/data/segments.json";
import series from "@/data/tension.json";
import { VIDEO } from "@/config/video";
import type { MatchBundle, Shape } from "./bundle";
import { statsbombLedger } from "./fantasy";
import type { Ev, Frame, Moment, Player, Segment, Team, XY } from "./types";

/**
 * The WC 2022 final, from the StatsBomb pipeline in /scripts, in the generic bundle shape.
 * This is the only file that knows about the generated JSON. Argentina is home, France away.
 */
const SIDE: Record<string, Team> = { ARG: "home", FRA: "away" };
const side = <T extends { team?: unknown }>(x: T): T => (typeof x.team === "string" && x.team in SIDE ? { ...x, team: SIDE[x.team] } : x);

// rough pitch spots per StatsBomb position, attacking left to right
export const SPOT: Record<string, XY> = {
  Goalkeeper: [6, 40], "Right Back": [30, 70], "Right Center Back": [22, 52], "Center Back": [22, 40], "Left Center Back": [22, 28], "Left Back": [30, 10],
  "Right Wing Back": [42, 72], "Left Wing Back": [42, 8], "Right Defensive Midfield": [40, 50], "Center Defensive Midfield": [38, 40], "Left Defensive Midfield": [40, 30],
  "Right Center Midfield": [50, 54], "Center Midfield": [50, 40], "Left Center Midfield": [50, 26], "Right Midfield": [56, 70], "Left Midfield": [56, 10],
  "Center Attacking Midfield": [64, 40], "Right Attacking Midfield": [64, 56], "Left Attacking Midfield": [64, 24], "Right Wing": [74, 68], "Left Wing": [74, 12],
  "Center Forward": [82, 40], "Right Center Forward": [80, 50], "Left Center Forward": [80, 30], "Secondary Striker": [72, 40],
};

let cached: MatchBundle | null = null;

export function featuredBundle(): MatchBundle {
  if (cached) return cached;
  const evs = (events as unknown as Ev[]).map(side);
  const af = photos.players as Record<string, number>;
  const players = (lineups as unknown as Player[]).map((p) => ({ ...side(p), af: af[p.id] }));
  const ms = (moments as unknown as Moment[]).map((m) => ({ ...side(m), source: "statsbomb" as const }));
  const shapes: Shape[] = evs
    .filter((e) => (e.k === "Starting XI" || e.k === "Tactical Shift") && e.xi && e.formation)
    .map((e) => ({ team: e.team, t: e.t, formation: e.formation!, xi: e.xi!.map((x) => ({ ...x, at: SPOT[x.pos] ?? [50, 40] })) }));
  const finalKick = ms.findLast((m) => m.type === "shootout_kick" && m.videoT != null);
  const off = match.periodOffset;
  cached = {
    id: "featured",
    version: 1,
    match: {
      home: { name: "Argentina", code: "ARG", color: "#75aadb", sub: "Messi's team" },
      away: { name: "France", code: "FRA", color: "#5a78ff", sub: "Mbappé's team" },
      competition: "FIFA World Cup 2022", round: "Final", date: match.date,
      venue: { name: "Lusail Stadium", city: "Lusail, Qatar" }, referee: "Szymon Marciniak (Poland)", fixtureId: photos.fixture,
      format: "knockout", isFinal: true, verified: true, source: "featured",
      sourceUrl: `https://www.youtube.com/watch?v=${VIDEO.youtubeId}`,
      credit: "StatsBomb open data",
      periodOffset: { "1": off["1"], "2": off["2"], "3": off["3"], "4": off["4"], "5": off["5"], total: off.total },
      recapAt: (finalKick?.videoT ?? VIDEO.duration - 8) + 4,
      positions: "real",
    },
    video: { youtubeId: VIDEO.youtubeId, title: VIDEO.title, duration: VIDEO.duration },
    moments: ms,
    segments: segments as Segment[],
    players,
    series: { ...series, momentumBasis: "events" },
    points: [],
    shapes,
    frames: frames as unknown as Record<string, Frame[]>,
    events: evs,
    jargon,
    bios: bios as Record<string, { en: string; hi: string }>,
  };
  cached.points = statsbombLedger(cached);
  return cached;
}
