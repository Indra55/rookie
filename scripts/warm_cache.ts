/**
 * Pre-generates AI output for everything a viewer is likely to see, so the demo works even when Groq
 * is rate limited or down. Runtime still calls Groq on a cache miss, and Ask is always live.
 *
 *   npm run dev            (in another terminal, with GROQ_API_KEY set)
 *   npm run warm           (BASE=http://localhost:3000 by default; ONLY=explain,card,room,recap to pick)
 *
 * It calls the real API routes, so the cache holds exactly what the app would generate, then saves
 * the server's cache snapshot to data/explain.cache.json. Safe to stop and rerun: hits are skipped.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import moments from "../data/moments.json";

type M = { id: string; type: string; importance: number; videoT: number | null };
const BASE = process.env.BASE ?? "http://localhost:3000";
const ONLY = new Set((process.env.ONLY ?? "explain,card,room,recap").split(","));
const LEVELS = ["new", "basics", "pro"], LANGS = ["en", "hi"], TEAMS = ["NEU", "ARG", "FRA"];
const SCENES = new Set(["offside", "goal", "penalty_awarded", "penalty_kick", "card", "big_chance", "big_save", "shootout_kick", "advantage"]);
const all = moments as M[];
const shown = all.filter((m) => m.videoT != null);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const jobs: { route: string; body: object }[] = [];
if (ONLY.has("explain"))
  for (const known of [[], ["*"]]) for (const m of shown.filter((x) => x.importance >= 2 && SCENES.has(x.type)))
    for (const level of LEVELS) for (const lang of LANGS)
      jobs.push({ route: "explain", body: { momentId: m.id, level, lang, team: "NEU", known: known.length ? [conceptOf(m)] : [] } });
if (ONLY.has("card"))
  for (const m of shown.filter((x) => x.type !== "added_time")) for (const level of LEVELS) for (const lang of LANGS) for (const team of TEAMS)
    jobs.push({ route: "line", body: { kind: "card", momentId: m.id, depth: "full", level, lang, team, known: [] } });
if (ONLY.has("room"))
  for (const m of all.filter((x) => x.importance >= 2)) for (const lang of LANGS) for (const team of TEAMS)
    jobs.push({ route: "room", body: { momentId: m.id, team, lang } });
if (ONLY.has("recap")) for (const level of LEVELS) for (const lang of LANGS) for (const team of TEAMS)
  jobs.push({ route: "recap", body: { level, lang, team, known: [] } });

function conceptOf(m: M) { return (all.find((x) => x.id === m.id) as unknown as { concept: string }).concept; }

async function main() {
  let done = 0, hit = 0, made = 0, failed = 0;
  for (const j of jobs) {
    let ok = false;
    for (let attempt = 0; attempt < 6 && !ok; attempt++) {
      const r = await fetch(`${BASE}/api/${j.route}`, { method: "POST", body: JSON.stringify(j.body) }).then((x) => x.json()).catch(() => null);
      const src = r?.source;
      if (src === "cache") { hit++; ok = true; }
      else if (src === "groq") { made++; ok = true; await sleep(j.route === "explain" || j.route === "recap" ? 4000 : 900); }
      else { await sleep(15000 * (attempt + 1)); }
    }
    if (!ok) failed++;
    if (++done % 20 === 0 || done === jobs.length) {
      process.stdout.write(`${done}/${jobs.length}  new ${made}  cached ${hit}  failed ${failed}\n`);
      await save();
    }
  }
  await save();
}
async function save() {
  const snap = await fetch(`${BASE}/api/dev-cache`).then((r) => r.json());
  writeFileSync(join(process.cwd(), "data", "explain.cache.json"), JSON.stringify(snap));
}
main();
