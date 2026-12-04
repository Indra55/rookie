import type { ConceptId } from "@/config/concepts";

/** Sides of the match. The featured final maps Argentina to home and France to away. */
export type Team = "home" | "away";
export type Support = Team | "NEU";
export type Level = "new" | "basics" | "pro";
export type Lang = "en" | "hi";
export type XY = [number, number];

export type MomentType =
  | "goal" | "penalty_awarded" | "penalty_kick" | "shootout_kick" | "offside" | "card" | "big_chance" | "big_save"
  | "advantage" | "free_kick" | "handball" | "substitution" | "added_time" | "extra_time" | "var_check";

/** Where a moment's facts come from. StatsBomb is the featured match; the others are "Any match" mode. */
export type MomentSource = "statsbomb" | "api_football" | "gemini";

export interface Moment {
  id: string; type: MomentType; concept: ConceptId; period: number; minute: number; second: number;
  matchT: number; videoT: number | null; segmentId: string | null;
  team: Team | null; player: number | null; location: XY | null; endLocation: XY | null;
  xg: number | null; card: "yellow" | "second_yellow" | "red" | null; outcome: string | null;
  importance: 1 | 2 | 3; callable: boolean; callAt?: number;
  kickIndex?: number; passer?: number; assist?: number; fouledBy?: number; fouled?: number | null;
  handball?: boolean; dive?: boolean; on?: number; reason?: string; note?: string;
  chain?: { from: XY; to: XY; pl: number; toPl?: number | null }[];
  /** Missing on the featured match's generated JSON, which is all StatsBomb. */
  source?: MomentSource;
  ownGoal?: boolean;
  /** Approximate positions read off the video by Gemini, on the same 120 x 80 pitch, attacking left to right. */
  positions?: { attacker?: XY; lastDefender?: XY; ball?: XY };
  /** Gemini's one-line description, for moments only Gemini saw. */
  desc?: string;
}
export interface Segment {
  id: string; kind: "live" | "replay" | "intro" | "post"; period: number;
  videoStart: number; videoEnd: number; clockStart: number; clockEnd: number;
}
export interface Player {
  id: number; name: string; short: string; number: number; team: Team; position: string; starter: boolean;
  /** API-Football player id, for the photo and the season card. Indexed matches use it as `id` already. */
  af?: number;
}
export interface Frame { at: XY; side: "att" | "def"; gk?: boolean; actor?: boolean; pl?: number }
/** A trimmed StatsBomb event. Featured match only. */
export interface Ev {
  k: string; p: number; t: number; team: Team; pl?: number; loc?: XY; end?: XY; ok?: boolean; assist?: boolean; keypass?: boolean;
  xg?: number; out?: string; pen?: boolean; card?: string; on?: number; gk?: string; won?: boolean; to?: number;
  formation?: string; xi?: { pl: number; pos: string }[]; id?: string;
}
export interface MatchTime { videoT: number; matchT: number; period: number; clock: number; kind: Segment["kind"] }
/** `tongue`: an Indian language everything is translated into and spoken in, through Sarvam. Text is then written in English first. */
export interface Prefs { team: Support; level: Level; lang: Lang; tongue?: import("./tongues").Tongue; /** First name, from the name card. */ name?: string }
export interface MatchState {
  matchT: number; period: number; clock: number; score: Record<Team, number>; pens: Record<Team, number>;
  kicks: { team: Team; player: number; scored: boolean }[];
  goals: Moment[]; cards: Moment[]; subs: Moment[]; past: Moment[]; last: Moment | null; finished: boolean;
}
