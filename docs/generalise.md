# Generalising Rookie beyond the WC 2022 final

Inventory of everything that assumed the featured match, written before the "Any match" work, and what replaced it.

## The data shape

There was no bundle type. `lib/data.ts` imported eleven JSON files at module level and every lib file and component read those globals (`MOMENTS`, `PLAYERS`, `SEGMENTS`, `SERIES`, `FRAMES`, `EVENTS`, `JARGON`, `MATCH`). Server routes looked moments up by id from the same globals.

Now: `MatchBundle` (`lib/bundle.ts`) is the one shape the app consumes. `Match` (`lib/match.ts`) wraps a bundle with the lookups (`player`, `short`, `teamName`, `other`, `getMoment`, period offsets, fantasy ledger). Every lib function takes the `Match` as its first argument, components get it from `useMatch()`, and routes load it with `loadMatch(bundleId)`. The featured match is built by `lib/featured.ts` into the same shape; it is the only file that imports the WC-final JSON.

## Hardcoded assumptions found

| Where | Assumption | Replaced by |
|---|---|---|
| `lib/types.ts` | `Team = "ARG" \| "FRA"`, `score: Record<"ARG"\|"FRA">` | `Team = "home" \| "away"`. The featured loader maps ARG to home, FRA to away. |
| `lib/data.ts` | `other()`, `teamName()` hardcode Argentina / France | `Match.other()`, `Match.teamName()` from `bundle.match.home/away` |
| `lib/clock.ts` | `MATCH.periodOffset` global | `bundle.match.periodOffset`, computed for indexed matches from the latest clock seen in each period |
| `lib/state.ts` | `scoreLine` prints "Argentina x-y France" | team names from the bundle |
| `lib/stakes.ts` | Knockout final only: extra time, penalties, "win the World Cup" | `bundle.match.format`: `league`, `knockout`, `knockout_two_legs`, `unknown`; "World Cup" wording only when the competition is a final |
| `lib/mood.ts` | `diff = ARG - FRA`, `late` scaled to a 120-minute match | home/away; `late` scales to the match's own length |
| `lib/tension.ts` | `SERIES` global, momentum label names ARG/FRA | bundle series, plus `momentumBasis` ("based on key moments" for indexed matches) |
| `lib/moments.ts` | Copy assumes StatsBomb xG on every shot; `extra_time` line says "a final needs a winner"; `var_check` headline is always "The goal stands" | xG lines only when `xg` exists; ET copy says "knockout"; VAR copy driven by outcome |
| `lib/fantasy.ts` | Ledger built from StatsBomb events (passes, duels, interceptions) at import time | ledger lives in the bundle. Featured: the same StatsBomb ledger. Indexed: generic events (goal, assist, card, own goal, penalty miss, save) |
| `lib/scenes.ts` | `FRAMES` global (StatsBomb 360), attack team from ARG/FRA | frames from the bundle; scenes from approximate Gemini positions or a schematic diagram when there are none (`positionsQuality`) |
| `lib/context.ts`, `lib/prompts.ts` | "watching the 2022 World Cup final, Argentina v France", lineups for ARG/FRA | title and lineups from the bundle; AI-detected facts are marked so Groq hedges |
| `lib/feed.ts` | `MOMENTS` global | `Match.moments` |
| `app/api/recap` + `RecapCard` | Hardcoded "Argentina 3-3 France", "4-2 on penalties", "3:3" score art | final state computed from the bundle; template recap built from goals |
| `app/api/*` | `momentOrNull(id)` from global moments | `bundleId` in the body, `loadMatch()` |
| `app/watch/Watch.tsx` | `FINAL_KICK` = last shootout kick triggers the recap; ARG/FRA header; StatsBomb footer | `Match.recapAt`; header, colours and footer from the bundle; source badge |
| `components/Setup.tsx` | Argentina / France / Neutral, "Messi's team" | home / away / Neutral from the bundle; support stored per match |
| `components/Pitch.tsx`, `TeamShape`, `MomentumBar`, `FantasyLens`, `PlayerCard`, `TensionLine` | `bg-arg` / `bg-fra`, `TEAM_FILL.ARG` | `--color-home` / `--color-away` (+ `-ink` for text on them), set per match with a contrast check |
| `components/TeamShape.tsx` | StatsBomb "Starting XI" events and StatsBomb position names | `bundle.shapes` (featured: from StatsBomb; indexed: API-Football grid) |
| `components/PlayerCard.tsx` | `data/players.json` bios; stats from StatsBomb events | featured bios kept; indexed: Groq one-liner, lazy and cached; "today's events" when there are no event stats |
| `components/CallIt.tsx` | "This kick could win the World Cup" | only when the next kick really can win it, named competition |
| `components/Player.tsx`, `TrackerPitch`, `config/video.ts` | one YouTube id, one duration | `bundle.video` |
| `data/overrides.json` | shootout segments and `callAt` hand-set for this video | still used, but only by the featured loader (via the generated JSON) |
| `data/jargon.json` | commentary transcript of this video | featured only; chips hide when the bundle has none |

## Features that hide when data is missing

- Jargon chips: only when `bundle.jargon` has entries (featured).
- Call it: only on penalty / shootout kicks whose `videoT` came straight from Gemini (`callable`), plus the featured VAR check.
- xG lines and meters: only when `xg` is set.
- Momentum: coarse, labelled "based on key moments", for indexed matches.
- Team shapes and the fantasy board: hidden when there are no lineups.
- Player stats grid: replaced by "today's events" when there are no event-level stats.

## Status

All of section 2 is done: the featured final loads through `featuredBundle()` like any indexed match, and its outputs match the original except two intended fixes (an offside with no known passer reads "A teammate is about to pass"; Coman's saved shootout kick reads "The keeper saves it.").

The indexing pipeline (section 3), landing page and `/watch/[id]` (section 4), telestrator modes (section 5) and tests (section 8) are in. See the README's "Any match" section for how it fits together.

Known limits:
- A highlight with no broadcast clock and no fixture found has no minutes to go on: its moments show as early first-half minutes, in the right order.
- API-Football's free plan covers a limited range of seasons; outside it, matches fall back to AI-detected events with a note saying why.
- On Vercel, set `KV_REST_API_URL`/`KV_REST_API_TOKEN`: the file fallback lives in `/tmp`, which functions don't share.
