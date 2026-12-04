# Rookie

Real-time AI match companion for fans new to football—works on **any public YouTube football highlight** (indexed on demand via Gemini + API-Football) and is architected for live feeds via a pluggable `DataSource` interface. Ships with the 2022 World Cup Final pre-indexed as a featured showcase (with StatsBomb 360 tracking) alongside any matches you index, translating events, rules, stakes, and approximate Dream11 fantasy points into spoiler-free explanations across English, Hinglish, and 10 Indian languages.

## Screenshots

| Landing | Live Match Companion (Featured Showcase) |
|---|---|
| ![Landing](docs/screenshots/landing.png) | ![Watch View](docs/screenshots/watch.png) |

| StatsBomb 360 Telestrator (`Explain it`) | Fantasy Lens (approx. Dream11 points) |
|---|---|
| ![Telestrator](docs/screenshots/telestrator.png) | ![Fantasy Lens](docs/screenshots/fantasy.png) |

## Architecture

### Runtime & AI Guardrail Pipeline

Code computes every fact (score, clock, xG, distances, stakes, mood, fantasy points). LLMs only rephrase facts into natural speech and are constrained by strict JSON schemas, a numeric hallucination check (`numbersOk`), per-route time budgets, warmed caches, and deterministic template fallbacks.

```mermaid
flowchart LR
  subgraph Client["Client (/watch)"]
    P["Video / YouTube / TrackerPitch"]
    DS["DataSource (HighlightSource)"]
    ENG["Match Engine (state, mood, stakes, fantasy, depth)"]
    UI["Watch UI (Moments, Telestrator, Ask, Fantasy, Fan Dex)"]
    P --> DS --> ENG --> UI
  end

  subgraph Server["Next.js API Routes"]
    API["/api/line · /api/explain · /api/ask · /api/recap"]
    CACHE["Memory + Warmed Cache (data/explain.cache.json)"]
    GUARD["Validator (JSON Schema + numbersOk + sentence check)"]
    TPL["Deterministic Templates (ROOKIE_OFFLINE=1 fallback)"]
    API --> CACHE
    CACHE -- miss --> GROQ["Groq (gpt-oss-120b / qwen3.8-27b)"]
    GROQ --> GUARD
    GUARD -- reject / timeout --> TPL
    GUARD -- pass --> CACHE
  end

  subgraph Voice["Multilingual Voice & Translation"]
    SARVAM["Sarvam AI (bulbul:v3 TTS · saaras:v4 STT · mayura:v1 Translate)"]
    KV["KV Store (Upstash Redis / FileStore)"]
    SARVAM <--> KV
  end

  UI <--> API
  UI <--> SARVAM
```

### Any-Match YouTube Indexing Pipeline (`POST /api/index`)

Paste any public football highlight (up to 15 minutes) to normalize it into a unified `MatchBundle`—the exact same schema used by pre-indexed matches. Jobs execute asynchronously via Next.js `after()` (`maxDuration = 300`) and cache permanently by YouTube video ID so any indexed match appears immediately in the match picker.

```mermaid
flowchart TD
  URL["YouTube URL (watch / youtu.be / Shorts)"] --> CHK["1. Validate via oEmbed + duration check (max 15m)"]
  CHK --> GEM["2. Gemini video pass (teams, kits, clock OCR, moments, positions)"]
  GEM --> ZOD["Zod schema validation + retry + confidence filter (0.5+)"]
  ZOD --> APIF["3. API-Football lookup (H2H, score orientation, events, lineups, stats)"]
  APIF --> MERGE["4. Timestamp merge (within 2m or 20s video window)"]
  MERGE --> LOC{"Unplaced key events?"}
  LOC -- yes --> GEM2["Targeted Gemini locate pass"]
  GEM2 --> BUNDLE
  LOC -- no --> BUNDLE["5. Build segments, tension/momentum series, generic fantasy ledger"]
  BUNDLE --> STORE["Persist MatchBundle in Redis / KV at /watch/yt-{videoId}"]
```

If API-Football has no fixture match or quota is exhausted, the pipeline degrades gracefully to Gemini-detected events (`confidence >= 0.7`), labels them as AI-detected in the UI, and instructs Groq to hedge phrasing.

## Key Capabilities

- **Adaptive Moment Feed**: Events render in sync with playback (`buildFeed`), collapsing highlight time jumps into expandable "Between the cuts" gaps. Explanations shorten automatically (`full` -> `short` -> `headline`) as concepts enter the user's `localStorage` Fan Dex.
- **Telestrator (`Explain it`)**: Pauses playback and renders a top-down SVG pitch with stepped audio narration. Supports three fidelity modes (`real` StatsBomb 360 positions, `approx` Gemini video-reconstructed positions, or `schematic`). Measured distances are rejected unless `quality === "real"`.
- **Spoiler-Free Ask (`POST /api/ask`)**: Streams answers strictly from `stateFromMatchT(mx, matchT)` with 3-turn conversation memory. Emits clickable replay tags (`[#moment-id]`) that jump playback to the referenced event.
- **Match State & Social Context**: Team-perspective Room Meter, scrubbable tension curve, momentum bar, LivingPitch, stakes calculator (league, knockout, two-legged aggregate, extra time, shootout), pre-penalty Call It prompts, and "In the room" lines.
- **Fantasy Lens**: Live approximate Dream11 points table (`config/fantasy_points.ts`), per-moment point swings, and per-player point breakdowns.
- **Player Cards (`/api/player`)**: Cut-out photos (API-Football) and match-day-filtered career stats from a ~1 MB gzipped Transfermarkt CC0 dataset (`data/player_db.json.gz`), preventing future-season spoilers.
- **Indian Languages & Voice**: English, Hinglish, and 10 Indian scripts via Sarvam AI (TTS, STT with match player-name keyterms, colloquial translation), cached by content hash in KV. Falls back to Web Speech API when `SARVAM_API_KEY` is absent.
- **Embed Fallback**: When YouTube blocks external embedding (e.g., FIFA `agrGb25mJzs`), `Player` switches automatically to `TrackerPitch`, running the match clock over a live halftone StatsBomb pitch.

## Model Routing & Guardrails

Config lives in [config/models.ts](config/models.ts).

| Workload | Provider & Model Chain | Budget | Guardrails |
|---|---|---|---|
| Telestrator scripts, full-time recap | Groq: `openai/gpt-oss-120b` | 6-8s | Strict JSON schema, element ID validation, `numbersOk`, template fallback |
| Moment cards, room mood, stakes | Groq: `qwen/qwen3.8-27b` -> `openai/gpt-oss-120b` | 3s | Sentence completeness check, `numbersOk`, warmed cache, template fallback |
| Streaming Ask Q&A | Groq: `openai/gpt-oss-120b` -> `qwen/qwen3.8-27b` | 8s | Context clipped to `matchT`, per-IP sliding-window rate limit, deterministic fallback |
| Highlight video indexing | Gemini: `gemini-3.5-flash` (+ fallback chain) | 225s total | Zod validation with error-carrying retry, duration cap (`900s`), 3 jobs/hr/IP |
| Offline commentary transcript | Groq: `whisper-large-v3-turbo` | offline | Used once during preprocessing (`scripts/transcribe.py`) |
| Indian TTS / STT / Translation | Sarvam: `bulbul:v3` / `saaras:v4` / `mayura:v1` | 12-20s | Content-hash KV cache, browser speech fallback |

**Hallucination guard (`lib/groq.ts`):** `numbersOk(out, source)` extracts all digits from model output and rejects any response containing a number absent from the structured facts payload. Rule definitions (offside, handball, VAR) are deterministic templates rather than LLM generations.

## Live Feed Extensibility

The UI depends solely on `DataSource` in [lib/feed.ts](lib/feed.ts):

```ts
export interface DataSource {
  subscribe(cb: (moment: Moment | null, state: MatchState) => void): () => void;
  now(): MatchTime;
}
```

`HighlightSource` maps video timestamps to match time via broadcast-clock segments. Swapping in a live socket provider (Opta, StatsBomb Live, or an internal Dream11 feed) requires implementing those two methods and feeding incoming events through the existing moment classifier; UI components and API routes stay unchanged.

## Featured Showcase Data Pipeline (`scripts/`)

Optionally pre-indexes a showcase match (currently the 2022 World Cup Final) into `data/*.json` using StatsBomb 360 open data so first-time visitors can try Rookie immediately without waiting for indexing (local video is never hosted or committed):

1. `fetch_statsbomb.py`: Pulls StatsBomb open events, lineups, and 360 freeze frames.
2. `extract_frames.py` + `ocr_clock.py`: Samples local highlight at 2 fps and OCRs the scoreboard clock via Tesseract (825/826 frames read).
3. `build_segments.py`: Infers live-play segments vs. replays from `match_clock - video_time` continuity (`data/overrides.json` handles the clockless shootout).
4. `build_moments.py` + `build_series.py`: Classifies 79 moments, attaches freeze frames, passing chains, Call It pauses, tension, and momentum series.
5. `transcribe.py` + `jargon.py` + `build_player_db.py`: Extracts commentary jargon (Whisper) and builds the Transfermarkt player database (`data/player_db.json.gz`).

## Repository Layout

```text
app/
  page.tsx                 # Landing page, WatchModal, IndexBox
  watch/[id]/page.tsx      # Unified watch view (featured + indexed matches)
  api/                     # line, explain, ask, recap, index, player, tts, stt, translate, matches
components/                # Player, Telestrator, MomentCard, AskPanel, FantasyLens, LivingPitch, TrackerPitch
config/                    # models.ts, concepts.ts, fantasy_points.ts, video.ts
lib/                       # Deterministic match engine (clock, state, mood, stakes, fantasy, feed, scenes)
lib/index/                 # YouTube validation, Gemini indexer, API-Football client, merge & series builders
scripts/                   # Offline StatsBomb, OCR clock sync, Whisper, Transfermarkt, cache warmer
data/                      # Pre-indexed featured showcase data, warmed AI cache, player DB
tests/                     # Vitest suites (132 tests)
```

## Local Setup & Verification

```bash
npm install
cp .env.example .env.local
npm run dev
```

### Environment Variables (`.env.example`)

- `GROQ_API_KEY`: Optional. Without it (or with `ROOKIE_OFFLINE=1`), warmed cache and deterministic templates serve the entire app.
- `GEMINI_API_KEY`, `API_FOOTBALL_KEY`: Enable "Bring your own match" YouTube highlight indexing.
- `KV_REST_API_URL`, `KV_REST_API_TOKEN`: Upstash Redis / Vercel KV for indexed bundles, jobs, and Sarvam caches (falls back to `.cache/kv` locally).
- `SARVAM_API_KEY`: Enables 10 Indian languages, Indian TTS voices, and multilingual voice STT.
- `NEXT_PUBLIC_LOCAL_VIDEO`: Set to `1` in dev to play local `wc2022.mp4` via `/api/dev-video`; use `?player=youtube|local|tracker` to force a backend.

### Checks & Utilities

```bash
npm test          # 132 Vitest tests (engine, indexer, flags, penalty, UI)
npm run typecheck # tsc --noEmit
npm run warm      # Pre-populate data/explain.cache.json against running server
```

## Attribution

- Match data: [API-Football](https://www.api-football.com/) (any indexed match), [StatsBomb Open Data](https://github.com/statsbomb/open-data) (featured showcase match).
- Player history: [Transfermarkt Datasets](https://github.com/dcaribou/transfermarkt-datasets) (CC0).
- Fantasy scoring: Approximate Dream11 football point rules (`config/fantasy_points.ts`), labeled as approximate in the UI.
