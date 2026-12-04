/**
 * The featured final's players carry StatsBomb ids, which have no photos. This finds the same final on
 * API-Football and pairs each player by team and shirt number, so player faces and season cards work there too.
 *
 *   API_FOOTBALL_KEY=... npx tsx scripts/map_featured_photos.ts      (2 requests, writes data/photos.json)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const KEY = process.env.API_FOOTBALL_KEY;
if (!KEY) throw new Error("API_FOOTBALL_KEY is not set");
const BASE = "https://v3.football.api-sports.io";
const ARGENTINA = 26, FRANCE = 2;

async function get<T>(path: string, params: Record<string, string | number>): Promise<T[]> {
  const r = await fetch(`${BASE}${path}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`, { headers: { "x-apisports-key": KEY! } });
  const j = (await r.json()) as { response: T[]; errors: unknown };
  if (!r.ok || (j.errors && !Array.isArray(j.errors) && Object.keys(j.errors as object).length)) throw new Error(`${path}: ${JSON.stringify(j.errors)}`);
  return j.response;
}

type Fx = { fixture: { id: number; date: string }; league: { name: string } };
type Lineup = { team: { id: number }; startXI: { player: { id: number; number: number; name: string } }[]; substitutes: { player: { id: number; number: number; name: string } }[] };

const root = join(__dirname, "..");
const lineups = JSON.parse(readFileSync(join(root, "data/lineups.json"), "utf8")) as { id: number; name: string; number: number; team: "ARG" | "FRA" }[];

async function main() {
  const fixtures = await get<Fx>("/fixtures/headtohead", { h2h: `${ARGENTINA}-${FRANCE}` });
  const final = fixtures.find((f) => f.fixture.date.startsWith("2022-12-18"));
  if (!final) throw new Error("2022 final not found");
  const teams = await get<Lineup>("/fixtures/lineups", { fixture: final.fixture.id });

  const out: Record<string, number> = {};
  for (const t of teams) {
    const side = t.team.id === ARGENTINA ? "ARG" : "FRA";
    for (const { player } of [...t.startXI, ...t.substitutes]) {
      const sb = lineups.find((p) => p.team === side && p.number === player.number);
      if (sb) out[sb.id] = player.id;
      else console.warn(`no StatsBomb player for ${side} #${player.number} ${player.name}`);
    }
  }
  writeFileSync(join(root, "data/photos.json"), JSON.stringify({ fixture: final.fixture.id, players: out }, null, 1) + "\n");
  console.log(`mapped ${Object.keys(out).length} of ${lineups.length} players (fixture ${final.fixture.id})`);
}
main().catch((e) => { console.error(e); process.exit(1); });
