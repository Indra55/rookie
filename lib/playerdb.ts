import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { Match } from "./match";
import type { Player } from "./types";

/**
 * Player cards from open data (Transfermarkt, via transfermarkt-datasets, CC0), built by scripts/build_player_db.py.
 * Appearances are kept per month, so a card shows what a player had done before this match and nothing after.
 */
type Row = [ym: number, club: number, games: number, goals: number, assists: number, minutes: number, yellows: number, reds: number];
interface DbPlayer { id: number; name: string; key: string; first: string; last: string; dob: string | null; nat: string | null; height: number | null; foot: string | null; pos: string | null; sub: string | null; m: Row[] }
interface Db { source: string; since: number; clubs: string[]; players: DbPlayer[] }

let db: Db | null = null;
const load = (): Db => (db ??= JSON.parse(gunzipSync(readFileSync(join(process.cwd(), "data", "player_db.json.gz"))).toString("utf8")) as Db);

export const plain = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/ø/g, "o").toLowerCase().trim();
const tokens = (s: string) => plain(s).replace(/\./g, ". ").split(/\s+/).map((t) => t.replace(/\.$/, "")).filter((t) => t && !/^\d+$/.test(t));

export interface Totals { games: number; goals: number; assists: number; minutes: number; yellows: number; reds: number }
export interface SeasonCard {
  name: string; age: number | null; nationality: string | null; heightCm: number | null; foot: string | null;
  position: string | null; role: string | null; club: string | null;
  /** This season up to the month before the match. */
  season: Totals & { label: string };
  /** The full season before. */
  last: (Totals & { label: string; club: string | null }) | null;
  /** Everything since the dataset starts, before this match. */
  career: Totals & { since: number };
  source: string;
}

/** Our player (API-Football or StatsBomb name, a team name, a match date) -> the dataset's player, or null. */
function find(d: Db, p: Player, team: string, ym: number): DbPlayer | null {
  const n = tokens(p.name);
  if (!n.length) return null;
  // StatsBomb has full legal names ("Lionel Andrés Messi Cuccittini"); the short name is the one people use
  const alt = tokens(p.short).at(-1);
  const last = n[n.length - 1], initial = n.length > 1 && n[0].length <= 2 ? n[0][0] : null, full = n.join(" ");
  const named = d.players.filter((x) => {
    const k = x.key.split(" ");
    return x.key === full || k[k.length - 1] === last || (alt != null && k[k.length - 1] === alt) || (k.length === 1 && n.includes(x.key)) || (n.length === 1 && k.includes(n[0]));
  });
  if (!named.length) return null;
  const t = plain(team), tLast = t.split(" ").at(-1)!;
  const clubAt = (x: DbPlayer) => { const r = x.m.filter((row) => row[0] <= ym).at(-1); return r && r[1] >= 0 ? plain(d.clubs[r[1]]) : ""; };
  const sameSide = named.filter((x) => clubAt(x).includes(tLast) || plain(x.nat ?? "") === t);
  const byInitial = (xs: DbPlayer[]) => (initial ? xs.filter((x) => x.first.startsWith(initial)) : xs);
  if (sameSide.length) return (byInitial(sameSide).length ? byInitial(sameSide) : sameSide)[0];
  // a club change the dataset dates later (a mid-season signing): accept only a name nobody else shares
  const exact = byInitial(named).filter((x) => x.key === full || n.length > 1);
  return exact.length === 1 && named.length <= 2 ? exact[0] : null;
}

const sum = (rows: Row[]): Totals => rows.reduce((t, r) => ({ games: t.games + r[2], goals: t.goals + r[3], assists: t.assists + r[4], minutes: t.minutes + r[5], yellows: t.yellows + r[6], reds: t.reds + r[7] }),
  { games: 0, goals: 0, assists: 0, minutes: 0, yellows: 0, reds: 0 });
const label = (start: number) => `${start}/${String(start + 1).slice(2)}`;
const ROLE: Record<string, string> = {
  "Centre-Forward": "ST", "Second Striker": "SS", "Left Winger": "LW", "Right Winger": "RW", "Attacking Midfield": "CAM", "Central Midfield": "CM",
  "Defensive Midfield": "CDM", "Left Midfield": "LM", "Right Midfield": "RM", "Centre-Back": "CB", "Left-Back": "LB", "Right-Back": "RB", Goalkeeper: "GK",
};

export function seasonCard(mx: Match, p: Player): SeasonCard | null {
  const date = mx.info.date;
  if (!date) return null;
  const d = load();
  const ym = Number(date.slice(0, 4) + date.slice(5, 7));
  const x = find(d, p, mx.teamName(p.team), ym);
  if (!x) return null;
  const before = x.m.filter((r) => r[0] < ym);
  const year = Number(date.slice(0, 4)), month = Number(date.slice(5, 7));
  const start = month >= 7 ? year : year - 1;
  const inSeason = (s: number) => (r: Row) => r[0] >= s * 100 + 7 && r[0] <= (s + 1) * 100 + 6;
  const lastRows = before.filter(inSeason(start - 1));
  const clubOf = (rows: Row[]) => {
    const n = new Map<number, number>();
    for (const r of rows) if (r[1] >= 0) n.set(r[1], (n.get(r[1]) ?? 0) + r[2]);
    const top = [...n].sort((a, b) => b[1] - a[1])[0];
    return top ? d.clubs[top[0]] : null;
  };
  const dob = x.dob ? new Date(x.dob) : null, on = new Date(date);
  const age = dob ? on.getFullYear() - dob.getFullYear() - (on < new Date(on.getFullYear(), dob.getMonth(), dob.getDate()) ? 1 : 0) : null;
  return {
    name: x.name, age, nationality: x.nat, heightCm: x.height, foot: x.foot, position: x.sub ?? x.pos, role: x.sub ? ROLE[x.sub] ?? null : x.pos === "Goalkeeper" ? "GK" : null,
    club: clubOf(before.slice(-3)),
    season: { ...sum(before.filter(inSeason(start))), label: label(start) },
    last: lastRows.length ? { ...sum(lastRows), label: label(start - 1), club: clubOf(lastRows) } : null,
    career: { ...sum(before), since: d.since },
    source: d.source,
  };
}
