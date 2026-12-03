import type { MatchBundle } from "./bundle";
import { minuteLabel } from "./clock";
import type { Moment, Player, Support, Team } from "./types";

/** A bundle plus the lookups every part of the app needs. Cheap to build, immutable once built. */
export class Match {
  readonly id: string;
  private byId: Map<number, Player>;
  private momentById: Map<string, Moment>;

  constructor(readonly b: MatchBundle) {
    this.id = b.id;
    this.byId = new Map(b.players.map((p) => [p.id, p]));
    this.momentById = new Map(b.moments.map((m) => [m.id, m]));
  }

  get info() { return this.b.match; }
  get moments() { return this.b.moments; }
  get segments() { return this.b.segments; }
  get players() { return this.b.players; }
  get video() { return this.b.video; }
  get featured() { return this.b.match.source === "featured"; }

  player = (id?: number | null) => (id == null ? undefined : this.byId.get(id));
  short = (id?: number | null) => this.player(id)?.short ?? "a player";
  getMoment = (id: string) => this.momentById.get(id);
  other = (t: Team): Team => (t === "home" ? "away" : "home");
  teamName = (t: Support | null) => (t === "home" ? this.b.match.home.name : t === "away" ? this.b.match.away.name : "both teams");
  code = (t: Support | null) => (t === "home" ? this.b.match.home.code : t === "away" ? this.b.match.away.code : "NEU");

  /** Clock shown on TV plus period -> one timeline that never goes backwards. */
  off = (period: number) => this.b.match.periodOffset[String(period) as "1"] ?? 0;
  toMatchT = (period: number, clock: number) => clock + this.off(period);
  get totalT() { return this.b.match.periodOffset.total; }
  get hasShootout() { return this.b.moments.some((m) => m.type === "shootout_kick"); }
  /** Minutes are shown only when the match clock is known; otherwise "". */
  get clockKnown() { return this.b.match.clockKnown !== false; }
  minute = (period: number, clock: number) => (this.clockKnown ? minuteLabel(period, clock) : "");
  minuteOf = (m: { period: number; minute: number; second: number }) => this.minute(m.period, m.minute * 60 + m.second);
  get hasXg() { return this.b.moments.some((m) => m.xg != null); }
}
