import type { Ev, Frame, Moment, Player, Segment, Team, XY } from "./types";

/**
 * Everything the app needs to run one match. The featured final and every match indexed from
 * YouTube are built into this same shape, and nothing downstream knows which one it has.
 */
export interface MatchBundle {
  /** "featured", or "yt-<videoId>" for an indexed highlight. */
  id: string;
  version: 1;
  match: MatchInfo;
  video: { youtubeId: string; title: string; duration: number; embeddable?: boolean };
  moments: Moment[];
  segments: Segment[];
  players: Player[];
  series: { tension: number[]; momentum: number[]; momentumBasis: "events" | "moments" };
  /** Fantasy points, in match order. Built from StatsBomb for the featured match, from generic events otherwise. */
  points: PointEvent[];
  /** Formation per team over time, for the team shape panel. Empty when lineups are unknown. */
  shapes: Shape[];
  /** StatsBomb 360 / shot freeze frames by moment id. Featured only. */
  frames: Record<string, Frame[]>;
  /** StatsBomb events, for per-player stats. Featured only. */
  events: Ev[];
  /** Commentary jargon chips. Featured only (needs a transcript). */
  jargon: Jargon[];
  /** Short player bios by player id. Featured: hand-written. Indexed: filled lazily by /api/bio. */
  bios: Record<string, { en: string; hi: string }>;
  /** Team totals from API-Football, when known. Used as context for Ask. */
  stats?: Record<Team, Record<string, string | number>>;
}

export type MatchFormat = "league" | "knockout" | "knockout_two_legs" | "unknown";

/** How a kit's colours are laid out, for the banner a club gets where a country gets its flag. */
export const KIT_PATTERNS = ["solid", "stripes", "hoops", "halves", "sash", "band", "hband", "diagonal"] as const;
export type KitPattern = (typeof KIT_PATTERNS)[number];
/** A kit: 1 to 3 hex colours, main colour first, and how they are laid out. */
export interface Kit { colors: string[]; pattern: KitPattern }

export interface TeamInfo {
  name: string;
  /** Three-letter code for tight spaces. */
  code: string;
  /** Kit colour, as hex. */
  color: string;
  /** The whole kit, when the indexer could see it. Clubs without a flag are drawn from it. */
  kit?: Kit;
  /** Crest image URL (API-Football), when the match was found there. Otherwise /api/crest looks it up by name. */
  crest?: string;
  /** Short line under the team on the setup screen. */
  sub?: string;
}

export interface MatchInfo {
  home: TeamInfo;
  away: TeamInfo;
  competition?: string;
  round?: string;
  date?: string;
  /** Stadium and city, when the data provider has them. */
  venue?: { name: string; city?: string };
  referee?: string;
  /** API-Football fixture id, when the match was found there. */
  fixtureId?: number;
  format: MatchFormat;
  /** True when a final in the round name makes "win the trophy" wording right. */
  isFinal: boolean;
  /** Which leg this is, for knockout_two_legs, when known. */
  leg?: 1 | 2;
  /** The first leg's goals by this match's home/away, for a second leg. */
  aggregate?: Record<Team, number>;
  /** Events confirmed by a data provider (false: Gemini only, shown as "AI-detected events"). */
  verified: boolean;
  /** Which match-data provider supplied the verified fixture, when verified. */
  provider?: "apifootball" | "espn";
  source: "featured" | "youtube";
  sourceUrl?: string;
  /** Why the events are unverified, when they are, in words for the viewer. */
  note?: string;
  /** "Match data: ..." credit for the footer. */
  credit: string;
  /** Seconds added to the broadcast clock of each period so match time never goes backwards. "total" is the match length. */
  periodOffset: Record<"1" | "2" | "3" | "4" | "5" | "total", number>;
  /** Video second after which the recap opens. */
  recapAt: number;
  /** False when the video showed no clock and no fixture was found: match time then runs with the video and minutes are hidden. */
  clockKnown?: boolean;
  /** "real" = StatsBomb positions, "approx" = read off the video, "schematic" = none. */
  positions: "real" | "approx" | "schematic";
}

export interface Jargon { videoT: number; phrase: string; meaning_rookie: string; meaning_hinglish: string }
export interface PointEvent { t: number; pl: number; pts: number; why: string }
export interface Shape { team: Team; t: number; formation: string; xi: { pl: number; pos: string; at: XY }[] }
